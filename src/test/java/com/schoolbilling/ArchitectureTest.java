package com.schoolbilling;

import com.tngtech.archunit.core.importer.*;
import com.tngtech.archunit.core.domain.*;
import com.tngtech.archunit.library.dependencies.SlicesRuleDefinition;
import java.util.Set;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ArchitectureTest {
    private final JavaClasses classes = new ClassFileImporter().withImportOption(new ImportOption.DoNotIncludeTests())
            .importPackages("com.schoolbilling");
    private static final String ROOT = "com.schoolbilling.";
    private static final Set<String> MODULES = Set.of("auth","tenant","settings","student","fee","income","expenditure",
            "salary","cashbank","accounting","dailyoperations","report","approvalnotification","audit","document");
    @Test void modulesHaveNoCycles() {
        SlicesRuleDefinition.slices().matching("com.schoolbilling.(*)..").should().beFreeOfCycles().check(classes);
    }
    @Test void recognizesEveryApplicationModule() {
        for (var type : classes) {
            if (!type.getPackageName().startsWith(ROOT)) continue;
            var module = type.getPackageName().substring(ROOT.length()).split("[.]",2)[0];
            assertTrue(module.equals("shared") || MODULES.contains(module), type::getName);
        }
    }
    @Test void webAdaptersCannotManageTransactionsOrPersistence() {
        for (var type : classes) {
            if (!type.getPackageName().contains(".api.") && !type.getPackageName().endsWith(".api")
                    && !type.isAnnotatedWith(org.springframework.web.bind.annotation.RestController.class)) continue;
            for (var dependency : type.getDirectDependenciesFromSelf()) {
                String target = dependency.getTargetClass().getName();
                for (String prefix : Set.of("java.sql.", "javax.sql.", "jakarta.persistence.", "org.hibernate.",
                        "org.springframework.jdbc.", "org.springframework.transaction.", "org.springframework.data.")) {
                    assertFalse(target.startsWith(prefix), dependency::getDescription);
                }
            }
        }
    }

    @Test void businessServicesCannotBypassSchoolOperations() {
        String raw = ROOT + "tenant.SchoolAccess";
        String guard = ROOT + "tenant.SchoolOperations";
        var service = classes.get(ROOT + "settings.infrastructure.DatabaseSettings");
        for (var type : classes) {
            for (var call : type.getMethodCallsFromSelf()) {
                String target = call.getTargetOwner().getName();
                if (target.equals(guard) && !type.getName().equals(guard)) {
                    assertEquals(service, type, call::getDescription);
                }
                if (target.equals(raw) && !type.getName().equals(guard) && !type.getName().equals(raw)) {
                    assertEquals(ROOT + "auth.api.IdentityController", type.getName(), call::getDescription);
                    assertEquals("read", call.getTarget().getName());
                }
                if (target.equals(raw + "$Accountant") && call.getTarget().getName().equals("decide")) {
                    assertEquals(guard, type.getName(), call::getDescription);
                }
            }
        }
        var required = new java.util.HashMap<>(java.util.Map.of(
                "get", "SETTINGS_READ", "update", "SETTINGS_UPDATE",
                "years", "ACADEMIC_CATALOG_READ", "classes", "ACADEMIC_CATALOG_READ",
                "sections", "ACADEMIC_CATALOG_READ"));
        for (var method : service.getMethods()) {
            if (!method.getModifiers().contains(JavaModifier.PUBLIC)) continue;
            var permission = required.remove(method.getName());
            assertNotNull(permission, method::getFullName);
            var grants = method.getFieldAccesses().stream()
                    .filter(a -> a.getTargetOwner().getName().equals(ROOT + "tenant.Permission"))
                    .map(a -> a.getTarget().getName()).toList();
            assertEquals(java.util.List.of(permission), grants, method::getFullName);
            var calls = method.getMethodCallsFromSelf().stream()
                    .filter(c -> c.getTargetOwner().getName().equals(guard))
                    .map(c -> c.getTarget().getName()).toList();
            assertEquals(java.util.List.of(method.getName().equals("update") ? "write" : "read"),
                    calls, method::getFullName);
        }
        assertTrue(required.isEmpty(), required::toString);
    }

    @Test void externalDependenciesUsePublicModuleInterfaces() {
        for (var origin : classes) {
            for (var dependency : origin.getDirectDependenciesFromSelf()) {
                var target = dependency.getTargetClass();
                if (!target.getPackageName().startsWith(ROOT)) continue;
                String relative = target.getPackageName().substring(ROOT.length());
                String module = relative.split("[.]",2)[0];
                if (!MODULES.contains(module) || origin.getPackageName().equals(ROOT+module)
                        || origin.getPackageName().startsWith(ROOT+module+".")) continue;
                assertTrue(relative.equals(module) && target.getModifiers().contains(JavaModifier.PUBLIC),
                        dependency::getDescription);
                assertFalse(origin.getPackageName().startsWith(ROOT+"shared."), dependency::getDescription);
            }
        }
    }
}
