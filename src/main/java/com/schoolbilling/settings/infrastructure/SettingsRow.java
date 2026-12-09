package com.schoolbilling.settings.infrastructure;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(schema="finance",name="school_settings")
class SettingsRow {
    @Id UUID id;
    @Column(name="school_id", nullable=false) UUID schoolId;
    @Column(name="display_name", length=120) String displayName;
    @Column(length=3) String currency;
    @Column(length=64) String timezone;
    @Version long version;
    @Column(name="updated_at") Instant updatedAt;
    @Column(name="created_at") Instant createdAt;
}
