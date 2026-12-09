package com.schoolbilling.shared.money;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

/** Exact representation for the agreed NUMERIC(19,2) boundary. */
public record InrAmount(BigDecimal value) {
    public InrAmount {
        value = Objects.requireNonNull(value).setScale(2, RoundingMode.UNNECESSARY);
        if (value.precision() > 19) throw new IllegalArgumentException("Amount exceeds storage precision");
    }
}
