#!/usr/bin/env bash
# Runtime user ID (PUID) and group ID (PGID) detection helper.
# Can be sourced by configure scripts (via scripts/configure-lib.sh) or run standalone.

# Detect the current user's numeric UID/GID and user/group names via `id`.
# Sets: DETECTED_UID, DETECTED_GID, DETECTED_USER, DETECTED_GROUP
detect_user_group_ids() {
    local id_cmd="${id_bin:-id}"
    command -v "$id_cmd" >/dev/null 2>&1 || fatal "id command not found: ${id_cmd}"

    DETECTED_UID="$("$id_cmd" -u)" || fatal "Failed to detect current UID using ${id_cmd}"
    DETECTED_GID="$("$id_cmd" -g)" || fatal "Failed to detect current GID using ${id_cmd}"
    validate_uint "UID" "$DETECTED_UID"
    validate_uint "GID" "$DETECTED_GID"

    DETECTED_USER="$("$id_cmd" -un 2>/dev/null || printf '%s' "$DETECTED_UID")"
    DETECTED_GROUP="$("$id_cmd" -gn 2>/dev/null || printf '%s' "$DETECTED_GID")"
}

# Resolve PUID and PGID dynamically at runtime via `id -u` / `id -g`.
# Always computes fresh values from the current user, ignoring any preset PUID/PGID.
# Sets: PUID, PGID, DETECTED_UID, DETECTED_GID, DETECTED_USER, DETECTED_GROUP
resolve_user_group_ids() {
    detect_user_group_ids
    PUID="$DETECTED_UID"
    PGID="$DETECTED_GID"

    if (( PUID == 0 )); then
        warn "Running as root (UID=0, GID=${PGID}); Docker bind mounts will be owned by root"
    fi

    info "Detected runtime user/group: ${DETECTED_USER}(${PUID}):${DETECTED_GROUP}(${PGID})"
}

_user_id_usage() {
    cat <<EOF
NAME
     user-id.sh - detect current runtime user ID (PUID) and group ID (PGID)

SYNOPSIS
     user-id.sh [OPTION]

OPTIONS
    -u, --uid
        Print only the numeric user ID

    -g, --gid
        Print only the numeric group ID

    --json
        Print UID, GID, username, and group name as JSON

    -h, --help
        Display usage information and exit
EOF
}

_user_id_main() {
    set -o errexit
    set -o nounset
    set -o pipefail

    local script_dir
    script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" 2>/dev/null && pwd)"
    # shellcheck source=./configure-lib.sh
    source "${script_dir}/configure-lib.sh"

    local output_mode="env"
    while (($# > 0)); do
        case "${1:-}" in
            -u | --uid)
                output_mode="uid"
                ;;
            -g | --gid)
                output_mode="gid"
                ;;
            --json)
                output_mode="json"
                ;;
            -h | --help)
                _user_id_usage
                exit 0
                ;;
            *)
                fatal "Unrecognized argument: ${1:-}"
                ;;
        esac
        shift
    done

    detect_user_group_ids

    case "$output_mode" in
        env)
            printf 'PUID=%s\nPGID=%s\n' "$DETECTED_UID" "$DETECTED_GID"
            ;;
        uid)
            printf '%s\n' "$DETECTED_UID"
            ;;
        gid)
            printf '%s\n' "$DETECTED_GID"
            ;;
        json)
            printf '{"uid":%s,"gid":%s,"user":"%s","group":"%s"}\n' \
                "$DETECTED_UID" "$DETECTED_GID" "$DETECTED_USER" "$DETECTED_GROUP"
            ;;
    esac
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
    _user_id_main "$@"
fi
