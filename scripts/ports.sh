#!/usr/bin/env bash
# Port availability and local bindability verification helper.
# Checks internal config collisions, Linux OS port limits (unprivileged port start
# and kernel reserved ports), active listening/bound sockets (ss/lsof), and live
# TCP/UDP bindability (node/python3).
# Can be sourced by configure scripts (via scripts/configure-lib.sh) or run standalone.

_PORTS_WARNED_NO_SOCKET_TOOL=0
_PORTS_WARNED_NO_PROBE_TOOL=0

# Return 0 if the given hostname or IP refers to the local machine.
is_local_host() {
    local host="${1:-}"
    host="${host#[}"
    host="${host%]}"
    host="${host,,}"

    case "$host" in
        localhost | 0.0.0.0 | :: | ::1 | 127.*)
            return 0
            ;;
        *)
            return 1
            ;;
    esac
}

# Parse a port spec of the form: <port>[/<proto>][:<label>]
# Sets: PORT_SPEC_PORT, PORT_SPEC_PROTO, PORT_SPEC_LABEL
_parse_port_spec() {
    local spec="$1"
    local port_proto label

    if [[ "$spec" == *":"* ]]; then
        port_proto="${spec%%:*}"
        label="${spec#*:}"
    else
        port_proto="$spec"
        label=""
    fi

    local port proto
    if [[ "$port_proto" == *"/"* ]]; then
        port="${port_proto%%/*}"
        proto="${port_proto#*/}"
        proto="${proto,,}"
    else
        port="$port_proto"
        proto="tcp"
    fi

    validate_port "${label:-port}" "$port"

    case "$proto" in
        tcp | udp | both) ;;
        *)
            fatal "Invalid protocol '${proto}' in port spec '${spec}' (expected tcp, udp, or both)"
            ;;
    esac

    PORT_SPEC_PORT="$port"
    PORT_SPEC_PROTO="$proto"
    PORT_SPEC_LABEL="${label:-${port}/${proto}}"
}

# Check OS-level port enablement / restrictions (privileged port threshold and kernel reserved ports).
# Sets PORT_CHECK_ERROR on failure and returns 1.
check_port_os_limits() {
    local port="$1"
    local proto="$2"
    local label="$3"

    PORT_CHECK_ERROR=""

    local unprivileged_start=1024
    if [[ -r /proc/sys/net/ipv4/ip_unprivileged_port_start ]]; then
        local raw_start
        raw_start="$(< /proc/sys/net/ipv4/ip_unprivileged_port_start)"
        raw_start="${raw_start//[[:space:]]/}"
        if [[ "$raw_start" =~ ^[0-9]+$ ]]; then
            unprivileged_start="$raw_start"
        fi
    fi

    local uid
    uid="$("${id_bin:-id}" -u)"
    if (( port < unprivileged_start && uid != 0 )); then
        PORT_CHECK_ERROR="Port ${port}/${proto} (${label}) is privileged (< ${unprivileged_start}, from ip_unprivileged_port_start) and cannot be bound without root or CAP_NET_BIND_SERVICE"
        return 1
    fi

    if [[ -r /proc/sys/net/ipv4/ip_local_reserved_ports ]]; then
        local reserved_raw
        reserved_raw="$(< /proc/sys/net/ipv4/ip_local_reserved_ports)"
        reserved_raw="${reserved_raw//[[:space:]]/}"
        if [[ -n "$reserved_raw" ]]; then
            local -a ranges
            local entry range_start range_end
            IFS=',' read -ra ranges <<< "$reserved_raw"
            for entry in "${ranges[@]}"; do
                [[ -z "$entry" ]] && continue
                if [[ "$entry" == *-* ]]; then
                    range_start="${entry%%-*}"
                    range_end="${entry#*-}"
                    if [[ "$range_start" =~ ^[0-9]+$ && "$range_end" =~ ^[0-9]+$ ]] \
                        && (( port >= 10#$range_start && port <= 10#$range_end )); then
                        PORT_CHECK_ERROR="Port ${port}/${proto} (${label}) is reserved by the kernel (/proc/sys/net/ipv4/ip_local_reserved_ports: ${entry})"
                        return 1
                    fi
                elif [[ "$entry" =~ ^[0-9]+$ ]] && (( port == 10#$entry )); then
                    PORT_CHECK_ERROR="Port ${port}/${proto} (${label}) is reserved by the kernel (/proc/sys/net/ipv4/ip_local_reserved_ports: ${entry})"
                    return 1
                fi
            done
        fi
    fi

    return 0
}

# Check whether any process is already listening/bound on the given port and protocol.
# Uses `ss` (primary) with `lsof` as fallback.
# Sets PORT_CHECK_ERROR on conflict and returns 1.
check_port_in_use() {
    local port="$1"
    local proto="$2"
    local label="$3"

    PORT_CHECK_ERROR=""

    if command -v ss >/dev/null 2>&1; then
        local ss_flags="-H -lnt"
        if [[ "$proto" == "udp" ]]; then
            ss_flags="-H -lnu"
        fi

        local output
        # shellcheck disable=SC2086
        output="$(ss ${ss_flags}p "sport = :${port}" 2>/dev/null || ss ${ss_flags} "sport = :${port}" 2>/dev/null || true)"
        if [[ -n "$output" ]]; then
            local summary
            summary="$(
                awk '
                    {
                        addr = $4
                        proc = ""
                        for (i = 6; i <= NF; i++) {
                            proc = (proc ? proc " " : "") $i
                        }
                        item = (proc ? addr " " proc : addr)
                        if (!seen[item]++) {
                            out = (out ? out ", " : "") item
                        }
                    }
                    END { print out }
                ' <<< "$output"
            )"
            PORT_CHECK_ERROR="Port ${port}/${proto} (${label}) is already in use (${summary})"
            return 1
        fi
        return 0
    fi

    if command -v lsof >/dev/null 2>&1; then
        local output
        if [[ "$proto" == "tcp" ]]; then
            output="$(lsof -nP -iTCP:"${port}" -sTCP:LISTEN 2>/dev/null | tail -n +2 || true)"
        else
            output="$(lsof -nP -iUDP:"${port}" 2>/dev/null | tail -n +2 || true)"
        fi

        if [[ -n "$output" ]]; then
            local summary
            summary="$(
                awk '
                    {
                        item = $1 "(pid=" $2 ") " $9
                        if (!seen[item]++) {
                            out = (out ? out ", " : "") item
                        }
                    }
                    END { print out }
                ' <<< "$output"
            )"
            PORT_CHECK_ERROR="Port ${port}/${proto} (${label}) is already in use (${summary})"
            return 1
        fi
        return 0
    fi

    if (( ! _PORTS_WARNED_NO_SOCKET_TOOL )); then
        warn "Neither 'ss' nor 'lsof' is installed; relying on bind probe for port availability"
        _PORTS_WARNED_NO_SOCKET_TOOL=1
    fi
    return 0
}

# Attempt to briefly bind and close a real socket on (host, port, proto) to verify
# the local machine permits binding it right now.
# Sets PORT_CHECK_ERROR on failure and returns 1.
probe_port_bind() {
    local port="$1"
    local proto="$2"
    local label="$3"
    local bind_host="${4:-0.0.0.0}"

    PORT_CHECK_ERROR=""

    local probe_node=""
    if [[ -n "${node_bin:-}" && -x "${node_bin}" ]]; then
        probe_node="$node_bin"
    elif command -v node >/dev/null 2>&1; then
        probe_node="$(command -v node)"
    fi

    local err_msg=""
    if [[ -n "$probe_node" ]]; then
        if [[ "$proto" == "tcp" ]]; then
            if ! err_msg="$("$probe_node" -e '
                const net = require("node:net");
                const port = Number(process.argv[1]);
                const host = process.argv[2];
                const server = net.createServer();
                server.once("error", (err) => {
                    process.stderr.write(err.code || err.message);
                    process.exit(1);
                });
                server.listen({ port, host, exclusive: true }, () => {
                    server.close(() => process.exit(0));
                });
            ' "$port" "$bind_host" 2>&1)"; then
                :
            else
                return 0
            fi
        else
            local udp_type="udp4"
            if [[ "$bind_host" == *":"* ]]; then
                udp_type="udp6"
            fi
            if ! err_msg="$("$probe_node" -e '
                const dgram = require("node:dgram");
                const port = Number(process.argv[1]);
                const host = process.argv[2];
                const type = process.argv[3];
                const socket = dgram.createSocket({ type, reuseAddr: false });
                socket.once("error", (err) => {
                    process.stderr.write(err.code || err.message);
                    process.exit(1);
                });
                socket.bind(port, host, () => {
                    socket.close(() => process.exit(0));
                });
            ' "$port" "$bind_host" "$udp_type" 2>&1)"; then
                :
            else
                return 0
            fi
        fi
    elif command -v python3 >/dev/null 2>&1; then
        if ! err_msg="$(python3 -c '
import errno, socket, sys
port = int(sys.argv[1])
host = sys.argv[2]
proto = sys.argv[3]
family = socket.AF_INET6 if ":" in host else socket.AF_INET
sock_type = socket.SOCK_STREAM if proto == "tcp" else socket.SOCK_DGRAM
s = socket.socket(family, sock_type)
try:
    s.bind((host, port))
except OSError as e:
    code = errno.errorcode.get(e.errno, str(e))
    sys.stderr.write(code)
    sys.exit(1)
finally:
    s.close()
' "$port" "$bind_host" "$proto" 2>&1)"; then
            :
        else
            return 0
        fi
    else
        if (( ! _PORTS_WARNED_NO_PROBE_TOOL )); then
            warn "Neither 'node' nor 'python3' is available; skipping active socket bind probe"
            _PORTS_WARNED_NO_PROBE_TOOL=1
        fi
        return 0
    fi

    err_msg="${err_msg//$'\n'/ }"
    case "$err_msg" in
        EADDRINUSE)
            PORT_CHECK_ERROR="Port ${port}/${proto} (${label}) cannot be bound on ${bind_host}: already in use (EADDRINUSE)"
            ;;
        EACCES)
            PORT_CHECK_ERROR="Port ${port}/${proto} (${label}) cannot be bound on ${bind_host}: permission denied / port not enabled for current user (EACCES)"
            ;;
        *)
            PORT_CHECK_ERROR="Port ${port}/${proto} (${label}) cannot be bound on ${bind_host}: ${err_msg:-unknown error}"
            ;;
    esac
    return 1
}

# Verify a list of port specifications for collisions, OS limits, active occupancy,
# and live bindability. Aggregates all failures and prints them before returning 1.
#
# Usage: check_ports [--host=HOST] [--no-bind-probe] <port>[/<proto>][:<label>]...
check_ports() {
    local bind_host="0.0.0.0"
    local no_bind_probe=0
    local -a specs=()

    while (($# > 0)); do
        case "${1:-}" in
            --host | --host=*)
                cli_parse_arg "$@" || shift $?
                bind_host="$_param"
                ;;
            --no-bind-probe)
                no_bind_probe=1
                ;;
            --)
                shift
                specs+=("$@")
                break
                ;;
            *)
                specs+=("$1")
                ;;
        esac
        shift
    done

    if (( ${#specs[@]} == 0 )); then
        fatal "check_ports requires at least one port specification"
    fi

    local -a exp_ports=()
    local -a exp_protos=()
    local -a exp_labels=()
    local -A seen_label=()
    local -a errors=()

    local spec p_list p key
    for spec in "${specs[@]}"; do
        _parse_port_spec "$spec"
        if [[ "$PORT_SPEC_PROTO" == "both" ]]; then
            p_list=(tcp udp)
        else
            p_list=("$PORT_SPEC_PROTO")
        fi

        for p in "${p_list[@]}"; do
            key="${p}:${PORT_SPEC_PORT}"
            if [[ -n "${seen_label[$key]:-}" ]]; then
                errors+=("Port collision on ${PORT_SPEC_PORT}/${p} between ${seen_label[$key]} and ${PORT_SPEC_LABEL}")
            else
                seen_label[$key]="$PORT_SPEC_LABEL"
                exp_ports+=("$PORT_SPEC_PORT")
                exp_protos+=("$p")
                exp_labels+=("$PORT_SPEC_LABEL")
            fi
        done
    done

    local i port proto label failed_local
    for (( i = 0; i < ${#exp_ports[@]}; i++ )); do
        port="${exp_ports[i]}"
        proto="${exp_protos[i]}"
        label="${exp_labels[i]}"
        failed_local=0

        if ! check_port_os_limits "$port" "$proto" "$label"; then
            errors+=("$PORT_CHECK_ERROR")
            failed_local=1
        fi

        if ! check_port_in_use "$port" "$proto" "$label"; then
            errors+=("$PORT_CHECK_ERROR")
            failed_local=1
        fi

        if (( ! no_bind_probe && ! failed_local )); then
            if ! probe_port_bind "$port" "$proto" "$label" "$bind_host"; then
                errors+=("$PORT_CHECK_ERROR")
            fi
        fi
    done

    if (( ${#errors[@]} > 0 )); then
        local err
        for err in "${errors[@]}"; do
            echo -e "$0: ${RED}[ERROR]${NC} ${err}" >&2
        done
        return 1
    fi

    info "Verified ${#exp_ports[@]} port binding(s): all available and bindable"
    return 0
}

_ports_usage() {
    cat <<EOF
NAME
     ports.sh - verify host ports are conflict-free, available, and bindable

SYNOPSIS
     ports.sh [OPTION]... <PORT>[/<PROTO>][:<LABEL>]...

DESCRIPTION
     Checks each specified port for:
       1. Duplicate port assignments across arguments (config collisions)
       2. Linux OS port limits (ip_unprivileged_port_start, ip_local_reserved_ports)
       3. Active listening/bound sockets (via ss or lsof)
       4. Live socket bindability on the local machine (via node or python3)

     PROTO may be tcp (default), udp, or both.

OPTIONS
    --host=HOST
        Bind address to use for the live bind probe (default: 0.0.0.0)

    --no-bind-probe
        Skip the live socket bind probe

    -h, --help
        Display usage information and exit
EOF
}

_ports_main() {
    set -o errexit
    set -o nounset
    set -o pipefail

    local script_dir
    script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" 2>/dev/null && pwd)"
    # shellcheck source=./configure-lib.sh
    source "${script_dir}/configure-lib.sh"

    local -a pass_args=()
    while (($# > 0)); do
        case "${1:-}" in
            --host | --host=*)
                cli_parse_arg "$@" || shift $?
                pass_args+=("--host=${_param}")
                ;;
            --no-bind-probe)
                pass_args+=(--no-bind-probe)
                ;;
            -h | --help)
                _ports_usage
                exit 0
                ;;
            --)
                shift
                pass_args+=(-- "$@")
                break
                ;;
            -*)
                fatal "Unrecognized argument: ${1:-}"
                ;;
            *)
                pass_args+=("$1")
                ;;
        esac
        shift
    done

    if (( ${#pass_args[@]} == 0 )); then
        _ports_usage
        exit 1
    fi

    check_ports "${pass_args[@]}"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
    _ports_main "$@"
fi
