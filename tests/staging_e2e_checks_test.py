import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location('checks', Path(__file__).resolve().parents[1] / 'tools/staging_e2e_checks.py')
checks = importlib.util.module_from_spec(spec)
spec.loader.exec_module(checks)


class StagingChecks(unittest.TestCase):
    def test_production_refused(self):
        self.assertFalse(checks.target_allowed('https://rcm-audit.lovable.app', 'https://test.supabase.co', 'https://test.supabase.co', '1'))

    def test_live_backend_refused(self):
        for ref in ('mcqibmwriatitztyacyd', 'nqybanhbkwngworihnfb'):
            url = f'https://{ref}.supabase.co'
            self.assertFalse(checks.target_allowed('https://staging.example.test', url, url, '1'))

    def test_pair_mismatch_refused(self):
        self.assertFalse(checks.target_allowed('https://staging.example.test', 'https://test.supabase.co', 'https://other.supabase.co', '1'))

    def test_disposable_confirmation_required(self):
        self.assertFalse(checks.target_allowed('https://staging.example.test', 'https://test.supabase.co', 'https://test.supabase.co', ''))

    def test_verification_link_cannot_leave_pair(self):
        self.assertFalse(checks.verification_allowed('https://evil.test/verify', 'https://staging.example.test', 'https://test.supabase.co'))

    def test_empty_or_vague_ai_answer_rejected(self):
        self.assertFalse(checks.actionable_answer('Hello!'))
        self.assertTrue(checks.actionable_answer('Review the pending data quality issues before you start the audit.'))

    def test_truncated_pdf_rejected(self):
        self.assertFalse(checks.valid_pdf(b'%PDF-1.7'))
        self.assertTrue(checks.valid_pdf(b'%PDF-1.7\n' + b'0' * 1100 + b'\n%%EOF'))


if __name__ == '__main__':
    unittest.main()