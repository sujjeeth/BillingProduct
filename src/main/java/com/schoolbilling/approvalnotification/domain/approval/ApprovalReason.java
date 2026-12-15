package com.schoolbilling.approvalnotification.domain.approval;

import java.nio.charset.StandardCharsets;

final class ApprovalReason {
    private ApprovalReason() {}

    static String requireValid(String reason) {
        if (reason == null || reason.isBlank() || reason.codePointCount(0, reason.length()) > 500
                || !StandardCharsets.UTF_8.newEncoder().canEncode(reason)) {
            throw new IllegalArgumentException("Invalid approval reason");
        }
        return reason;
    }
}
