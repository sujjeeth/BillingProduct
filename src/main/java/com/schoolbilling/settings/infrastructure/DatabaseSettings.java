package com.schoolbilling.settings.infrastructure;

import com.schoolbilling.audit.AuditTrail;
import com.schoolbilling.settings.SchoolSettings;
import com.schoolbilling.tenant.Permission;
import com.schoolbilling.tenant.SchoolOperations;
import jakarta.persistence.EntityManager;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
class DatabaseSettings implements SchoolSettings {
    private final SchoolOperations operations;
    private final EntityManager em;
    private final JdbcClient jdbc;
    private final AuditTrail audit;
    DatabaseSettings(SchoolOperations operations, EntityManager em, JdbcClient jdbc, AuditTrail audit) {
        this.operations = operations;
        this.em = em;
        this.jdbc = jdbc;
        this.audit = audit;
    }

    public View get(UUID subject, UUID school) {
        return operations.read(subject, school, Permission.SETTINGS_READ, member -> {
            var row = em.createQuery("from SettingsRow where schoolId = :school", SettingsRow.class)
                    .setParameter("school", member.schoolId()).getSingleResultOrNull();
            if (row == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
            return new View(row.displayName, row.currency, row.timezone, row.version);
        });
    }

    public View update(UUID subject, UUID school, String name, long version, UUID correlation) {
        return operations.write(subject, school, Permission.SETTINGS_UPDATE, member -> {
            var id = jdbc.sql("""
                    UPDATE finance.school_settings SET display_name=?, version=version+1, updated_at=now()
                    WHERE school_id=? AND version=? RETURNING id
                    """).param(name.strip()).param(member.schoolId()).param(version).query(UUID.class).optional()
                    .orElseThrow(() -> new OptimisticLockingFailureException("Settings version changed"));
            audit.settingsChanged(member, id, correlation);
            return jdbc.sql("SELECT display_name,currency,timezone,version FROM finance.school_settings WHERE school_id=?")
                    .param(member.schoolId()).query(View.class).single();
        });
    }

    public List<Year> years(UUID subject, UUID school, int page, int size) {
        return operations.read(subject, school, Permission.ACADEMIC_CATALOG_READ, member -> jdbc.sql("""
                SELECT id,name,starts_on,ends_on,status FROM finance.academic_years
                WHERE school_id=? ORDER BY starts_on,id LIMIT ? OFFSET ?
                """).param(member.schoolId()).param(size).param((long)page*size).query(Year.class).list());
    }

    public List<SchoolClass> classes(UUID subject, UUID school, int page, int size) {
        return operations.read(subject, school, Permission.ACADEMIC_CATALOG_READ, member -> jdbc.sql("""
                SELECT id,name,display_order,active FROM finance.classes
                WHERE school_id=? ORDER BY display_order,name,id LIMIT ? OFFSET ?
                """).param(member.schoolId()).param(size).param((long)page*size).query(SchoolClass.class).list());
    }

    public List<Section> sections(UUID subject, UUID school, UUID classId, int page, int size) {
        return operations.read(subject, school, Permission.ACADEMIC_CATALOG_READ, member -> jdbc.sql("""
                SELECT id,class_id,name,active FROM finance.sections
                WHERE school_id=? AND class_id=? ORDER BY name,id LIMIT ? OFFSET ?
                """).param(member.schoolId()).param(classId).param(size).param((long)page*size).query(Section.class).list());
    }
}
