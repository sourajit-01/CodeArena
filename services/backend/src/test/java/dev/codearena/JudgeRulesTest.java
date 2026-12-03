package dev.codearena;
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
class JudgeRulesTest {
    @Test void tokenPolicyComparesTokens() {
        assertTrue(JudgeRules.matches("TOKENS", "1 2\n", "\t1\n2"));
        assertFalse(JudgeRules.matches("TOKENS", "12", "1 2"));
    }
    @Test void exactPolicyNormalizesOneTerminalNewline() {
        assertTrue(JudgeRules.matches("EXACT", "x\ny", "x\r\ny\r\n"));
        assertFalse(JudgeRules.matches("EXACT", "x", "x "));
    }
    @Test void mapsObservedSandboxStatuses() {
        assertEquals("TIME_LIMIT_EXCEEDED",JudgeRules.sandboxVerdict(5,""));
        assertEquals("OUTPUT_LIMIT_EXCEEDED",JudgeRules.sandboxVerdict(8,""));
        assertEquals("MEMORY_LIMIT_EXCEEDED",JudgeRules.sandboxVerdict(11,"Out of memory"));
        assertEquals("COMPILATION_ERROR",JudgeRules.sandboxVerdict(6,""));
        assertEquals("INTERNAL_JUDGE_ERROR",JudgeRules.sandboxVerdict(13,""));
    }

    @Test void distinguishesSampleResultsFromCustomRunsAndExecutionErrors() {
        assertEquals("ACCEPTED",JudgeRules.verdictForOutput("ACCEPTED","TOKENS","2","2\n"));
        assertEquals("WRONG_ANSWER",JudgeRules.verdictForOutput("ACCEPTED","TOKENS","2","0"));
        assertEquals("ACCEPTED",JudgeRules.verdictForOutput("ACCEPTED","TOKENS",null,"0"));
        assertEquals("RUNTIME_ERROR",JudgeRules.verdictForOutput("RUNTIME_ERROR","TOKENS","2","2"));
    }
}
