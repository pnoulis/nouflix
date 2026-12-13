# Pure-Bash RFC 3986-style URI parser and service URI resolver.
# Sourced by scripts/configure-lib.sh; do not execute directly.

URI_COMPONENT_SUFFIXES=(
    URI
    SCHEME
    ORIGIN
    HOST
    PORT
    USERNAME
    PASSWORD
    PATH
    QUERY
    FRAGMENT
)

# Parse a URI into its components and reconstruct the full URI.
# Applies an optional port override (overriding any port embedded in the URI).
#
# Sets:
#   URI_SCHEME, URI_USERNAME, URI_PASSWORD, URI_HOST, URI_PORT,
#   URI_ORIGIN, URI_PATH, URI_QUERY, URI_FRAGMENT, URI_FULL
#
# Usage: parse_uri <uri> [port_override]
parse_uri() {
    local raw_uri="$1"
    local port_override="${2:-}"

    URI_SCHEME=""
    URI_USERNAME=""
    URI_PASSWORD=""
    URI_HOST=""
    URI_PORT=""
    URI_ORIGIN=""
    URI_PATH=""
    URI_QUERY=""
    URI_FRAGMENT=""
    URI_FULL=""

    [[ -n "$raw_uri" ]] || fatal "URI must not be empty"

    local rest="$raw_uri"

    # Extract fragment (#...)
    if [[ "$rest" == *"#"* ]]; then
        URI_FRAGMENT="${rest#*#}"
        rest="${rest%%#*}"
    fi

    # Extract query (?...)
    if [[ "$rest" == *"?"* ]]; then
        URI_QUERY="${rest#*\?}"
        rest="${rest%%\?*}"
    fi

    # Extract scheme (scheme://), defaulting to http
    if [[ "$rest" == *"://"* ]]; then
        URI_SCHEME="${rest%%://*}"
        URI_SCHEME="${URI_SCHEME,,}"
        rest="${rest#*://}"
    else
        URI_SCHEME="http"
    fi

    if [[ ! "$URI_SCHEME" =~ ^[a-z][a-z0-9+.-]*$ ]]; then
        fatal "Invalid URI scheme '${URI_SCHEME}' in: ${raw_uri}"
    fi

    # Split authority and path on first '/'
    local authority
    if [[ "$rest" == *"/"* ]]; then
        authority="${rest%%/*}"
        URI_PATH="/${rest#*/}"
    else
        authority="$rest"
        URI_PATH=""
    fi

    # Split optional userinfo (user[:pass]@) from host[:port] on the last '@'
    local userinfo="" hostport="$authority"
    if [[ "$authority" == *"@"* ]]; then
        userinfo="${authority%@*}"
        hostport="${authority##*@}"
        if [[ "$userinfo" == *":"* ]]; then
            URI_USERNAME="${userinfo%%:*}"
            URI_PASSWORD="${userinfo#*:}"
        else
            URI_USERNAME="$userinfo"
            URI_PASSWORD=""
        fi
    fi

    # Split host and optional port (supporting bracketed IPv6 literals)
    if [[ "$hostport" == "["* ]]; then
        [[ "$hostport" == *"]"* ]] || fatal "Malformed IPv6 host in URI: ${raw_uri}"
        URI_HOST="${hostport%%]*}]"
        local after_bracket="${hostport#*]}"
        if [[ "$after_bracket" == ":"* ]]; then
            URI_PORT="${after_bracket#:}"
        elif [[ -n "$after_bracket" ]]; then
            fatal "Malformed host:port in URI: ${raw_uri}"
        fi
    elif [[ "$hostport" == *":"* ]]; then
        URI_HOST="${hostport%%:*}"
        URI_PORT="${hostport#*:}"
    else
        URI_HOST="$hostport"
        URI_PORT=""
    fi

    [[ -n "$URI_HOST" ]] || fatal "Missing host in URI: ${raw_uri}"

    # Explicit port override wins over any port embedded in the URI
    if [[ -n "$port_override" ]]; then
        URI_PORT="$port_override"
    fi

    if [[ -n "$URI_PORT" ]]; then
        validate_port "URI port" "$URI_PORT"
    fi

    # Reconstruct origin and full URI
    URI_ORIGIN="${URI_SCHEME}://"
    if [[ -n "$URI_USERNAME" || -n "$URI_PASSWORD" ]]; then
        URI_ORIGIN+="${URI_USERNAME}"
        if [[ -n "$URI_PASSWORD" ]]; then
            URI_ORIGIN+=":${URI_PASSWORD}"
        fi
        URI_ORIGIN+="@"
    fi
    URI_ORIGIN+="${URI_HOST}"
    if [[ -n "$URI_PORT" ]]; then
        URI_ORIGIN+=":${URI_PORT}"
    fi

    URI_FULL="${URI_ORIGIN}${URI_PATH}"
    if [[ -n "$URI_QUERY" ]]; then
        URI_FULL+="?${URI_QUERY}"
    fi
    if [[ -n "$URI_FRAGMENT" ]]; then
        URI_FULL+="#${URI_FRAGMENT}"
    fi
}

# Resolve a service URI following the <PREFIX>_URI / <PREFIX>_PORT convention.
# If <PREFIX>_PORT is set, it overrides any port component in <PREFIX>_URI and
# updates the reconstructed <PREFIX>_URI and <PREFIX>_ORIGIN accordingly.
#
# Sets:
#   <PREFIX>_URI, <PREFIX>_SCHEME, <PREFIX>_ORIGIN, <PREFIX>_HOST,
#   <PREFIX>_PORT, <PREFIX>_USERNAME, <PREFIX>_PASSWORD, <PREFIX>_PATH,
#   <PREFIX>_QUERY, <PREFIX>_FRAGMENT
#
# Usage: resolve_service_uri <PREFIX> [default_uri]
resolve_service_uri() {
    local prefix="$1"
    local default_uri="${2:-}"

    if [[ ! "$prefix" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then
        fatal "Invalid service URI prefix: ${prefix}"
    fi

    local uri_var="${prefix}_URI"
    local port_var="${prefix}_PORT"
    local raw_uri="${!uri_var:-$default_uri}"
    local port_override="${!port_var:-}"

    if [[ -z "$raw_uri" ]]; then
        if [[ -n "$port_override" ]]; then
            validate_port "$port_var" "$port_override"
        fi
        printf -v "${prefix}_URI" '%s' ""
        printf -v "${prefix}_SCHEME" '%s' ""
        printf -v "${prefix}_ORIGIN" '%s' ""
        printf -v "${prefix}_HOST" '%s' ""
        printf -v "${prefix}_PORT" '%s' "$port_override"
        printf -v "${prefix}_USERNAME" '%s' ""
        printf -v "${prefix}_PASSWORD" '%s' ""
        printf -v "${prefix}_PATH" '%s' ""
        printf -v "${prefix}_QUERY" '%s' ""
        printf -v "${prefix}_FRAGMENT" '%s' ""
        return 0
    fi

    parse_uri "$raw_uri" "$port_override"

    printf -v "${prefix}_URI" '%s' "$URI_FULL"
    printf -v "${prefix}_SCHEME" '%s' "$URI_SCHEME"
    printf -v "${prefix}_ORIGIN" '%s' "$URI_ORIGIN"
    printf -v "${prefix}_HOST" '%s' "$URI_HOST"
    printf -v "${prefix}_PORT" '%s' "$URI_PORT"
    printf -v "${prefix}_USERNAME" '%s' "$URI_USERNAME"
    printf -v "${prefix}_PASSWORD" '%s' "$URI_PASSWORD"
    printf -v "${prefix}_PATH" '%s' "$URI_PATH"
    printf -v "${prefix}_QUERY" '%s' "$URI_QUERY"
    printf -v "${prefix}_FRAGMENT" '%s' "$URI_FRAGMENT"
}

# Append -D__<PREFIX>_<COMPONENT>__=<value> m4 definitions for every component
# of a resolved service URI to the named array variable.
#
# Usage: append_service_uri_m4_defs <PREFIX> <array_var_name>
append_service_uri_m4_defs() {
    local prefix="$1"
    local -n _m4_defs_ref="$2"
    local suffix var

    for suffix in "${URI_COMPONENT_SUFFIXES[@]}"; do
        var="${prefix}_${suffix}"
        _m4_defs_ref+=("-D__${var}__=${!var:-}")
    done
}

# Print a URI with any embedded userinfo (username:password@) redacted for safe logging.
redact_uri() {
    local raw_uri="${1:-}"
    if [[ -z "$raw_uri" ]]; then
        printf '%s' ""
        return 0
    fi

    local scheme_part="" rest="$raw_uri"
    if [[ "$rest" == *"://"* ]]; then
        scheme_part="${rest%%://*}://"
        rest="${rest#*://}"
    fi

    local authority path_rest=""
    if [[ "$rest" == *"/"* ]]; then
        authority="${rest%%/*}"
        path_rest="/${rest#*/}"
    elif [[ "$rest" == *"?"* ]]; then
        authority="${rest%%\?*}"
        path_rest="?${rest#*\?}"
    elif [[ "$rest" == *"#"* ]]; then
        authority="${rest%%#*}"
        path_rest="#${rest#*#}"
    else
        authority="$rest"
    fi

    if [[ "$authority" == *"@"* ]]; then
        authority="***@${authority##*@}"
    fi

    printf '%s' "${scheme_part}${authority}${path_rest}"
}
