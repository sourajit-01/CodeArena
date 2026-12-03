import unittest
from app.main import validate_answer

class OutputTests(unittest.TestCase):
    def test_valid(self):
        answer = validate_answer('{"answer":"Try a frequency map.","nextStep":"Check repeated values.","complexityEstimate":"O(n) average"}', 1)
        self.assertEqual(answer.nextStep, "Check repeated values.")

    def test_missing_fields(self):
        with self.assertRaises(ValueError):
            validate_answer('{"answer":"A hint"}', 1)

    def test_full_code_in_conceptual_hint(self):
        with self.assertRaises(ValueError):
            validate_answer('{"answer":"def solve(): pass","nextStep":"Submit it"}', 1)

if __name__ == "__main__":
    unittest.main()
