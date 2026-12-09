package com.schoolbilling.settings;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface SchoolSettings {
    record View(String displayName, String currency, String timezone, long version) {}
    record Year(UUID id, String name, LocalDate startsOn, LocalDate endsOn, String status) {}
    record SchoolClass(UUID id, String name, int displayOrder, boolean active) {}
    record Section(UUID id, UUID classId, String name, boolean active) {}
    View get(UUID subject, UUID school);
    View update(UUID subject, UUID school, String name, long version, UUID correlation);
    List<Year> years(UUID subject, UUID school, int page, int size);
    List<SchoolClass> classes(UUID subject, UUID school, int page, int size);
    List<Section> sections(UUID subject, UUID school, UUID classId, int page, int size);
}
