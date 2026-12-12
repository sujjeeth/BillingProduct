package com.schoolbilling.approvalnotification.domain.approval;

/** Material schemas supported by this domain slice. Deployment policy belongs to the target owner. */
public enum ApprovalKind {
    BANK_SLOT_AUTHORIZATION,
    BANK_OBSERVATION_VERIFICATION
}
