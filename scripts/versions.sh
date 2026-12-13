# Command discovery and semantic version matching helpers.
# Sourced by scripts/configure-lib.sh; do not execute directly.

# Extract the first semantic version (X.Y or X.Y.Z) from `<program> --version` (or `-version`).
get_command_version() {
    local program="$1"
    local output
    output="$("$program" --version 2>&1)" || output="$("$program" -version 2>&1)" || return 1
    if [[ "$output" =~ ([0-9]+\.[0-9]+(\.[0-9]+)?) ]]; then
        printf '%s\n' "${BASH_REMATCH[1]}"
        return 0
    fi
    return 1
}

# Compare an installed version against a version template supporting '*' wildcards.
# Usage: compare_versions <installed> <op> <required>
# Supported operators: ==, =, !=, >=, <=, >, <
compare_versions() {
    local installed="${1#v}"
    local op="$2"
    local required="${3#v}"

    local -a inst req
    IFS='.' read -ra inst <<< "$installed"
    IFS='.' read -ra req <<< "$required"

    # Pad installed version to 3 numeric components
    inst[0]="${inst[0]:-0}"
    inst[1]="${inst[1]:-0}"
    inst[2]="${inst[2]:-0}"

    # Pad required template: preserve trailing wildcard (e.g. 12.* -> 12.*.*), else 0
    local req_len="${#req[@]}"
    local pad="0"
    if (( req_len > 0 )) && [[ "${req[req_len - 1]}" == "*" ]]; then
        pad="*"
    fi
    req[0]="${req[0]:-$pad}"
    req[1]="${req[1]:-$pad}"
    req[2]="${req[2]:-$pad}"

    local cmp=0
    local i a b
    for i in 0 1 2; do
        [[ "${req[i]}" == "*" ]] && continue
        if [[ ! "${inst[i]}" =~ ^[0-9]+$ || ! "${req[i]}" =~ ^[0-9]+$ ]]; then
            return 1
        fi
        a=$((10#${inst[i]}))
        b=$((10#${req[i]}))
        if (( a < b )); then
            cmp=-1
            break
        elif (( a > b )); then
            cmp=1
            break
        fi
    done

    case "$op" in
        "==" | "=") (( cmp == 0 )) ;;
        "!=")       (( cmp != 0 )) ;;
        ">=")       (( cmp >= 0 )) ;;
        "<=")       (( cmp <= 0 )) ;;
        ">")        (( cmp > 0 )) ;;
        "<")        (( cmp < 0 )) ;;
        *)          fatal "Unsupported version comparison operator: $op" ;;
    esac
}

# Check whether a command exists and optionally satisfies a version constraint.
# Sets: CHECK_CMD_PATH, CHECK_CMD_VERSION, CHECK_CMD_ERROR
# Usage: check_command <cmd> [version_template] [op]
check_command() {
    local cmd="$1"
    local required="${2:-}"
    local op="${3:-==}"

    CHECK_CMD_PATH=""
    CHECK_CMD_VERSION=""
    CHECK_CMD_ERROR=""

    if [[ "$cmd" == */* ]]; then
        if [[ -x "$cmd" ]]; then
            CHECK_CMD_PATH="$cmd"
        else
            CHECK_CMD_ERROR="not found or not executable: ${cmd}"
            return 1
        fi
    else
        if ! CHECK_CMD_PATH="$(command -v "$cmd" 2>/dev/null)"; then
            CHECK_CMD_ERROR="not found in PATH"
            return 1
        fi
    fi

    if [[ -z "$required" ]]; then
        return 0
    fi

    if ! CHECK_CMD_VERSION="$(get_command_version "$CHECK_CMD_PATH")"; then
        CHECK_CMD_ERROR="failed to determine version (${CHECK_CMD_PATH})"
        return 1
    fi

    if ! compare_versions "$CHECK_CMD_VERSION" "$op" "$required"; then
        CHECK_CMD_ERROR="expected ${op} ${required}, found ${CHECK_CMD_VERSION} (${CHECK_CMD_PATH})"
        return 1
    fi

    return 0
}

# Require a command (and optional version constraint), logging on success or aborting on failure.
# Usage: require_command <cmd> [version_template] [op]
require_command() {
    local cmd="$1"
    local required="${2:-}"
    local op="${3:-==}"
    local label
    label="$(basename -- "$cmd")"

    if ! check_command "$cmd" "$required" "$op"; then
        fatal "${label}: ${CHECK_CMD_ERROR}"
    fi

    if [[ -n "$CHECK_CMD_VERSION" ]]; then
        info "Checking for ${label}... ${CHECK_CMD_VERSION} (${CHECK_CMD_PATH})"
    else
        info "Checking for ${label}... ${CHECK_CMD_PATH}"
    fi
}
