import importlib.util
import sys
from pathlib import Path
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'tools'))
from staging_suite_guard import require_staging, targets, database_target, result_matches
from importlib import import_module
rls = import_module('test-project-rls')


class StagingGuardTests(unittest.TestCase):
    def setUp(self):
        self.env = {'APP_ENV':'staging','TEST_APP_URL':'https://synthetic-copy.example.test',
                    'TEST_SUPABASE_URL':'https://synthetic-copy.supabase.co',
                    'TEST_APP_BACKEND_URL':'https://synthetic-copy.supabase.co','TEST_PROJECT_IS_DISPOSABLE':'1'}

    def test_exact_staging_required(self):
        for value in (None,'','production','development','Staging'):
            with self.assertRaises(RuntimeError): require_staging({'APP_ENV':value})

    def test_live_and_pairing_refused(self):
        for change in ({'TEST_APP_URL':'https://rcm-audit.lovable.app'},
                       {'TEST_APP_BACKEND_URL':'https://other.supabase.co'},
                       {'TEST_SUPABASE_URL':'https://mcqibmwriatitztyacyd.supabase.co'},
                       {'TEST_SUPABASE_URL':'https://nqybanhbkwngworihnfb.supabase.co','TEST_APP_BACKEND_URL':'https://nqybanhbkwngworihnfb.supabase.co'}):
            with self.assertRaises(RuntimeError): targets({**self.env,**change})

    def test_database_must_match(self):
        with self.assertRaises(RuntimeError):
            database_target({**self.env,'TEST_DB_URL':'postgresql://test:synthetic@db.other.supabase.co/postgres'})

    def test_denial_cannot_be_constraint_or_missing_function(self):
        self.assertTrue(result_matches('deny',sqlstate='42501'))
        self.assertTrue(result_matches('deny',affected=0))
        for state in ('23505','23503','42883','P0001'):
            self.assertFalse(result_matches('deny',sqlstate=state))
        self.assertFalse(result_matches('allow',affected=0))
        self.assertTrue(result_matches('allow',affected=1))

    def test_admin_coverage_omission_blocks(self):
        with self.assertRaises(ValueError):
            rls.validate_manifest({'synthetic_generator':'tools/generate_synthetic_data.py','admin_functions':{}},['admin_dashboard'])

    def test_source_inventory_contains_known_admin_mutations(self):
        inventory = rls.admin_inventory()
        self.assertIn('admin_set_upload_limits',inventory)
        self.assertIn('admin_unpublish_report',inventory)
        self.assertGreater(len(inventory),40)

    def test_generated_sql_tests_all_personas_and_strict_denials(self):
        sql = rls.extra_sql({'admin_dashboard':[{'signature':'admin_dashboard()','sql':'select admin_dashboard()',
            'postcondition_sql':'select true','denial_sqlstates':['42501'],
            'expected':{p:'allow' if p=='admin' else 'deny' for p in rls.PERSONAS}}]}, {})
        for persona in rls.PERSONAS: self.assertIn(persona,sql)
        self.assertIn("'error 42501'",sql)
        self.assertIn('ADMIN_OVERLOAD_COVERAGE_MISSING',sql)
        self.assertIn('TABLE_EXPECTATION_COVERAGE_MISSING',sql)


if __name__=='__main__': unittest.main()