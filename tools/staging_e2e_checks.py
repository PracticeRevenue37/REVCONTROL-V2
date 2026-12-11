"""Pure staging test guards; never imported by the app."""
from urllib.parse import urlparse


def target_allowed(app, backend, paired_backend, disposable):
    a, b = urlparse(app), urlparse(backend)
    forbidden = ('rcm-audit.lovable.app', 'mcqibmwriatitztyacyd', 'nqybanhbkwngworihnfb', '51e0241f-fb2f-410b-8ec9-c7580831a3bf')
    return bool(disposable == '1' and a.scheme == 'https' and b.scheme == 'https'
                and a.hostname and b.hostname and b.hostname.endswith('.supabase.co')
                and backend.rstrip('/') == paired_backend.rstrip('/')
                and not any(x in app or x in backend for x in forbidden))


def verification_allowed(link, app, backend):
    parsed = urlparse(link)
    return parsed.scheme == 'https' and parsed.netloc in (urlparse(app).netloc, urlparse(backend).netloc)


def actionable_answer(text):
    import re
    return len(text.strip()) >= 30 and bool(re.search(r'\b(upload|review|complete|check|confirm|resolve|contact|start|open|select)\b', text, re.I))


def valid_pdf(data):
    return len(data) > 1000 and data.startswith(b'%PDF-') and b'%%EOF' in data[-1024:]