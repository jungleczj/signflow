"""One authorized proxy robots diagnostic; never treats CONNECT as source HTTP."""
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'private/discovery-contact-review-20261205/portland-me-route-diagnostic-20261212'
URL = 'https://css.portlandmaine.gov/robots.txt'
UA = 'SignFlow-public-source-review/1.0'


def save(path, data):
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as f:
        f.write(data)


def main():
    port = json.loads((OUT / 'port-check-authorized.private.json').read_text())
    if port.get('tcpConnected') is not True:
        raise ValueError('AUTHORIZED_LOCAL_PORT_NOT_CONNECTED')
    target = OUT / 'robots.response'
    if target.exists() or (OUT / 'request.private.json').exists():
        raise ValueError('SINGLE_REQUEST_ALREADY_USED')
    save(target, b'')
    # --disable is first so no curlrc can add credentials, redirects, weakened
    # TLS or an altered User-Agent. Proxy is scoped to this command only.
    argv = ['curl', '--disable', '--proxy', 'http://127.0.0.1:7897', '--noproxy', '',
            '--proto', '=https', '--max-time', '15', '--max-filesize', '102400',
            '--max-redirs', '0', '--user-agent', UA, '--silent', '--show-error',
            '--output', str(target), '--write-out',
            '%{http_code}\n%{http_connect}\n%{ssl_verify_result}\n%{time_total}\n', URL]
    observed = datetime.now(timezone.utc).isoformat()
    try:
        result = subprocess.run(argv, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=20, check=False)
    except subprocess.TimeoutExpired as error:
        result = subprocess.CompletedProcess(argv, 124, error.stdout or b'', error.stderr or b'')
    body = target.read_bytes()
    values = result.stdout.decode('ascii', errors='replace').splitlines()
    final = int(values[0]) if values and values[0].isdigit() and values[0] != '000' else None
    connect = int(values[1]) if len(values) > 1 and values[1].isdigit() and values[1] != '000' else None
    stderr = result.stderr
    reason = ('TLS_ERROR_SYSCALL' if b'SSL_ERROR_SYSCALL' in stderr else
              'TLS_ERROR' if result.returncode == 35 else
              'TLS_CERTIFICATE_VERIFY_FAILED' if result.returncode == 60 else
              'TIMEOUT' if result.returncode in (28, 124) else
              'BODY_LIMIT' if result.returncode == 63 else
              'CURL_ERROR' if result.returncode else None)
    row = {'url': URL, 'method': 'GET', 'observedAt': observed,
           'route': 'EXISTING_LOCAL_HTTP_PROXY_127.0.0.1:7897',
           'executionPermission': 'require_escalated', 'userAgent': UA,
           'strictTls': True, 'redirectsFollowed': 0, 'accountOrCredentialsRead': False,
           'proxyConnectStatus': connect, 'finalSourceHttpStatus': final,
           'curlExitCode': result.returncode, 'safeErrorType': reason,
           'sslVerifyResult': int(values[2]) if len(values) > 2 and values[2].isdigit() else None,
           'elapsedSeconds': float(values[3]) if len(values) > 3 else None,
           'bytes': len(body), 'capturedBytesHash': 'sha256:' + sha256(body).hexdigest(),
           'sourceResponseComplete': final is not None and result.returncode == 0,
           'sourceRawHash': 'sha256:' + sha256(body).hexdigest() if final is not None and result.returncode == 0 else None,
           'responseFile': target.name, 'normalRequestCount': 1,
           'sourceAccessAccepted': False, 'continuationAllowed': False}
    if final in (401, 403, 429):
        row['outcome'] = 'NOT_ALLOWED_SOURCE_HTTP'
    elif final in (200, 404) and result.returncode == 0:
        row['outcome'] = 'SOURCE_ROBOTS_READ_REQUIRES_POLICY_REVIEW'
    else:
        row['outcome'] = 'UNAVAILABLE_STOPPED'
    save(OUT / 'curl-stderr.private.txt', stderr)
    save(OUT / 'request.private.json', (json.dumps(row, indent=2) + '\n').encode())
    print(json.dumps({k: row[k] for k in ('outcome', 'proxyConnectStatus', 'finalSourceHttpStatus',
          'curlExitCode', 'safeErrorType', 'bytes', 'sourceResponseComplete', 'elapsedSeconds')}))


if __name__ == '__main__':
    main()
