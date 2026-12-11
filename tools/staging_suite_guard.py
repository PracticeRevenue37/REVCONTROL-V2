"""Standalone test tooling. Pure validation runs before any I/O to a target."""
import os
from urllib.parse import urlparse


def require_staging(env=None):
    env = os.environ if env is None else env
    if env.get('APP_ENV') != 'staging':
        raise RuntimeError('BLOCKED: APP_ENV must be exactly staging')


def targets(env=None):
    env = os.environ if env is None else env
    require_staging(env)
    app = env.get('TEST_APP_URL', '').rstrip('/')
    backend = env.get('TEST_SUPABASE_URL', '').rstrip('/')
    a, b = urlparse(app), urlparse(backend)
    forbidden = ('rcm-audit.lovable.app', 'mcqibmwriatitztyacyd', 'nqybanhbkwngworihnfb', '51e0241f-fb2f-410b-8ec9-c7580831a3bf')
    if (env.get('TEST_PROJECT_IS_DISPOSABLE') != '1'
            or env.get('TEST_APP_BACKEND_URL', '').rstrip('/') != backend
            or a.scheme != 'https' or b.scheme != 'https'
            or not a.hostname or not b.hostname or not b.hostname.endswith('.supabase.co')
            or a.username or b.username or a.query or b.query or a.fragment or b.fragment
            or b.path not in ('', '/') or any(x in app or x in backend for x in forbidden)):
        raise RuntimeError('BLOCKED: separate disposable staging pair required')
    return app, backend


def database_target(env=None):
    env = os.environ if env is None else env
    _, backend = targets(env)
    connection = env.get('TEST_DB_URL', '')
    db = urlparse(connection)
    project = urlparse(backend).hostname.split('.')[0]
    from urllib.parse import unquote
    if (db.scheme not in ('postgres', 'postgresql') or not db.username or not db.password
            or not (db.hostname == f'db.{project}.supabase.co'
                    or (db.hostname and db.hostname.endswith('.pooler.supabase.com')
                        and unquote(db.username).endswith('.' + project)))):
        raise RuntimeError('BLOCKED: database must match the separate test project')
    return connection


def result_matches(expected, affected=None, sqlstate=None):
    """Constraint, fixture and session errors are not proof of role authorization."""
    if expected == 'deny':
        return sqlstate == '42501' or (sqlstate is None and affected == 0)
    if expected == 'allow':
        return sqlstate is None and isinstance(affected, int) and affected > 0
    raise ValueError('BLOCKED: unreviewed expectation')