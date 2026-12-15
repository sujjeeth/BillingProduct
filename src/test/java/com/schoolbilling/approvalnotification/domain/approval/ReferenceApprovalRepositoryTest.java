package com.schoolbilling.approvalnotification.domain.approval;

import com.schoolbilling.approvalnotification.application.approval.ApprovalRepository;
import java.time.Instant;
import java.util.UUID;

final class ReferenceApprovalRepositoryTest extends ApprovalRepositoryContract {
    private final ReferenceApprovalRepository.Database database = new ReferenceApprovalRepository.Database();
    private volatile Instant now;

    @Override ApprovalRepository inSchool(UUID authorizedSchool) {
        return new ReferenceApprovalRepository(database, authorizedSchool, () -> now);
    }

    @Override void at(Instant instant) { now = instant; }
}
