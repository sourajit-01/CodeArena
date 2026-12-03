package dev.codearena;

import java.util.Arrays;
import java.util.Locale;
import java.util.regex.Pattern;

final class JudgeRules {
    private static final Pattern WHITESPACE = Pattern.compile("\\s+", Pattern.UNICODE_CHARACTER_CLASS);
    private JudgeRules() {}

    static boolean matches(String policy, String expected, String actual) {
        if ("EXACT".equals(policy)) return normalizeLines(expected).equals(normalizeLines(actual));
        return Arrays.equals(tokens(expected), tokens(actual));
    }
    static String verdictForOutput(String verdict,String policy,String expected,String actual) {
        if ("ACCEPTED".equals(verdict) && expected!=null && !matches(policy,expected,actual)) return "WRONG_ANSWER";
        return verdict;
    }
    static String sandboxVerdict(int status, String detail) {
        String message = detail == null ? "" : detail.toLowerCase(Locale.ROOT);
        return switch (status) {
            case 3 -> "ACCEPTED";
            case 4 -> "WRONG_ANSWER";
            case 5 -> "TIME_LIMIT_EXCEEDED";
            case 6 -> "COMPILATION_ERROR";
            case 8 -> "OUTPUT_LIMIT_EXCEEDED";
            case 7, 9, 10, 11, 12 -> {
                if (message.contains("out of memory") || message.contains("memory limit")) yield "MEMORY_LIMIT_EXCEEDED";
                if (message.contains("file size limit") || message.contains("output limit")) yield "OUTPUT_LIMIT_EXCEEDED";
                yield "RUNTIME_ERROR";
            }
            default -> "INTERNAL_JUDGE_ERROR";
        };
    }
    private static String[] tokens(String value) { return WHITESPACE.split(value.strip()); }
    private static String normalizeLines(String text) {
        String normalized=text.replace("\r\n","\n");
        return normalized.endsWith("\n") ? normalized.substring(0, normalized.length()-1) : normalized;
    }
}
