package com.schoolbilling.audit;

import com.schoolbilling.tenant.SchoolAccess.Membership;
import java.util.UUID;

public interface AuditTrail {
    void settingsChanged(Membership actor, UUID settingsId, UUID correlationId);
}
