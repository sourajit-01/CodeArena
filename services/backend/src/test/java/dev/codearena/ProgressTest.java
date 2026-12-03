package dev.codearena;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import java.time.LocalDate;
import java.util.TreeSet;
import org.junit.jupiter.api.Test;
class ProgressTest {
    @Test void streakContinuesThroughYesterdayAndDropsAfterGap() {
        var today=LocalDate.of(2026,7,14);
        var days=new TreeSet<>(java.util.List.of(today.minusDays(6),today.minusDays(5),today.minusDays(2),today.minusDays(1)));
        assertArrayEquals(new int[]{2,2},Progress.streaks(days,today));
        assertArrayEquals(new int[]{0,2},Progress.streaks(days,today.plusDays(1)));
    }
}
