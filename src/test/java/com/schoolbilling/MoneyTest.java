package com.schoolbilling;

import com.schoolbilling.shared.money.InrAmount;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class MoneyTest {
    @Test void acceptsBothSignedPrecisionLimitsAndRejectsOneExtraPaise() {
        var maximum = new BigDecimal("99999999999999999.99");
        for (var limit : java.util.List.of(maximum, maximum.negate())) {
            assertEquals(limit, new InrAmount(limit).value());
            var outside = limit.add(BigDecimal.valueOf(limit.signum(), 2));
            assertThrows(IllegalArgumentException.class, () -> new InrAmount(outside));
        }
    }

    @Test void preservesExactPaise() {
        assertEquals("2.50",new InrAmount(new BigDecimal("2.500")).value().toPlainString());
    }
    @Test void rejectsFractionalPaise() {
        assertThrows(ArithmeticException.class,() -> new InrAmount(new BigDecimal("0.001")));
    }
    @Test void enforcesDatabasePrecision() {
        assertThrows(IllegalArgumentException.class,() -> new InrAmount(new BigDecimal("100000000000000000")));
    }
}
