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
