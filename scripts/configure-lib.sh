# Shared toolchain-agnostic helper library for Nouflix configure scripts.
# Sourced by subproject and root configure scripts; do not execute directly.

if [[ -n "${_CONFIGURE_LIB_LOADED:-}" ]]; then
    return 0
fi
_CONFIGURE_LIB_LOADED=1

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

fatal() {
    echo -e "$0: ${RED}[ERROR]${NC} $*" >&2
    exit 1
}

warn() {
    echo -e "$0: ${YELLOW}[WARN]${NC} $*" >&2
}

info() {
    echo -e "$0: ${GREEN}[INFO]${NC} $*"
}

resolve_build_paths() {
    local src_abs="$1"
    cwd="$(pwd)"
    srcdir_top="$(realpath --relative-to="$cwd" "$src_abs")"
    buildir_abs="${cwd}/build"
    buildir="build"
}

load_env_file() {
    local file="$1"
    local line key value

    while IFS= read -r line || [[ -n "$line" ]]; do
        line="${line%$'\r'}"
        # Trim leading whitespace
        line="${line#"${line%%[![:space:]]*}"}"
        # Skip empty lines and comments
        [[ -z "$line" || "$line" == \#* ]] && continue
        # Strip optional leading 'export '
        if [[ "$line" == export[[:space:]]* ]]; then
            line="${line#export}"
            line="${line#"${line%%[![:space:]]*}"}"
        fi
        [[ "$line" != *=* ]] && continue

        key="${line%%=*}"
        value="${line#*=}"
        # Trim trailing whitespace on key
        key="${key%"${key##*[![:space:]]}"}"
        if [[ ! "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then
            warn "Ignoring invalid key '$key' in $file"
            continue
        fi

        # Strip surrounding matching single or double quotes
        if [[ "$value" =~ ^\"(.*)\"$ ]]; then
            value="${BASH_REMATCH[1]}"
        elif [[ "$value" =~ ^\'(.*)\'$ ]]; then
            value="${BASH_REMATCH[1]}"
        fi

        # Process environment takes precedence over .env (12-factor config)
        if [[ -z "${!key:-}" ]]; then
            export "$key=$value"
        fi
    done < "$file"
}

load_project_env() {
    local src_abs="$1"
    local root_abs="$2"

    if (( ${env_file_explicit:-0} )); then
        [[ -f "$env_file" ]] || fatal "Env file not found: $env_file"
        load_env_file "$env_file"
        info "Loaded environment from $env_file"
        return
    fi

    local local_env="${src_abs}/.env"
    local root_env="${root_abs}/.env"
    if [[ -f "$local_env" ]]; then
        load_env_file "$local_env"
        info "Loaded environment from $local_env"
    fi
    if [[ "$root_env" != "$local_env" && -f "$root_env" ]]; then
        load_env_file "$root_env"
        info "Loaded fallback environment from $root_env"
    fi
}

resolve_mode() {
    mode="${mode:-${MODE:-dev}}"
    case "$mode" in
        dev | development)
            mode=development
            ;;
        prod | production)
            mode=production
            ;;
        *)
            fatal "Unexpected mode: $mode"
            ;;
    esac
}

require_env() {
    local name="$1"
    if [[ -z "${!name:-}" ]]; then
        fatal "Missing required environment variable: ${name}"
    fi
}

require_secret() {
    local name="$1"
    if [[ "$name" != SECRET_* ]]; then
        fatal "Secret variable name must start with SECRET_: ${name}"
    fi
    if [[ -z "${!name:-}" ]]; then
        fatal "Missing required secret environment variable: ${name}"
    fi
}

validate_uint() {
    local name="$1"
    local value="$2"
    if [[ ! "$value" =~ ^[0-9]+$ ]]; then
        fatal "Invalid ${name}: ${value} (expected non-negative integer)"
    fi
}

validate_port() {
    local name="$1"
    local value="$2"
    if [[ ! "$value" =~ ^[0-9]+$ ]] || (( value < 1 || value > 65535 )); then
        fatal "Invalid ${name}: ${value} (expected 1-65535)"
    fi
}

render_template() {
    local template="$1"
    local output="$2"
    shift 2

    local m4_cmd="${m4_bin:-m4}"
    command -v "$m4_cmd" >/dev/null 2>&1 || fatal "m4 not found: $m4_cmd"

    local out_dir out_base tmp_file
    out_dir="$(dirname -- "$output")"
    out_base="$(basename -- "$output")"
    tmp_file="$(mktemp "${out_dir}/.${out_base}.XXXXXX")"
    if ! "$m4_cmd" -P "$@" "$template" > "$tmp_file"; then
        rm -f "$tmp_file"
        fatal "Failed to generate $output from $template"
    fi
    mv "$tmp_file" "$output"
}

render_makefile() {
    render_template "$@"
}

cli_parse_arg() {
    _param=
    local name value
    local -i toshift=0

    if (($# == 0)); then
        return $toshift
    elif [[ "$1" =~ .*=.* ]]; then
        name="${1%%=*}"
        value="${1#*=}"
    elif [[ "${2-}" =~ ^[^-] ]]; then
        name="$1"
        value="$2"
        ((toshift++))
    fi

    if [[ -z "${value-}" && ! "${OPTIONAL-}" ]]; then
        fatal "${name:-$1} requires an argument"
    fi

    _param="${value:-}"
    return $toshift
}

_configure_lib_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" 2>/dev/null && pwd)"
# shellcheck source=./versions.sh
source "${_configure_lib_dir}/versions.sh"
# shellcheck source=./url.sh
source "${_configure_lib_dir}/url.sh"
# shellcheck source=./user-id.sh
source "${_configure_lib_dir}/user-id.sh"
# shellcheck source=./ports.sh
source "${_configure_lib_dir}/ports.sh"
unset _configure_lib_dir
