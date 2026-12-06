"use client";
import LocalImage from "next/image";
import { useEffect, useRef, useState } from "react";
import { GraduationCap, Upload } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { type Profile, type SchoolConfig } from "@/config/settings";
import { schoolId } from "@/services/workspace";
import { saveProfile } from "@/services/settings";
import { Card, Editor, Field, Row } from "./shared";
export function Logo({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null),
    generation = useRef(0),
    [url, setUrl] = useState(""),
    [error, fail] = useState("");
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  async function choose(file?: File) {
    const id = ++generation.current;
    if (!file) return;
    fail("");
    if (
      !["image/png", "image/jpeg"].includes(file.type) ||
      file.size > 1.5 * 1024 * 1024
    ) {
      fail("Choose a PNG or JPEG up to 1.5 MB.");
      return;
    }
    const object = URL.createObjectURL(file);
    const img = new Image();
    img.src = object;
    try {
      await img.decode();
      if (id !== generation.current) {
        URL.revokeObjectURL(object);
        return;
      }
      setUrl(object);
      const reader = new FileReader();
      reader.onload = () => {
        if (id === generation.current) {
          change(String(reader.result));
          setUrl("");
        }
      };
      reader.onerror = () => {
        if (id === generation.current) {
          setUrl("");
          fail("This image could not be read.");
        }
      };
      reader.readAsDataURL(file);
    } catch {
      URL.revokeObjectURL(object);
      fail("This image could not be opened.");
    }
  }
  return (
    <div
      className="set-logo"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void choose(e.dataTransfer.files[0]);
      }}
    >
      <div className="set-emblem">
        {value ? (
          <LocalImage
            unoptimized
            height={40}
            width={40}
            alt="School logo preview"
            src={url || value}
          />
        ) : (
          <GraduationCap />
        )}
      </div>
      <div>
        <strong>School logo</strong>
        <small>Drop a PNG or JPEG here · Up to 1.5 MB</small>
      </div>
      <Button onClick={() => input.current?.click()}>
        <Upload size={14} />
        {value ? "Replace logo" : "Upload logo"}
      </Button>
      {value && (
        <Button
          onClick={() => {
            generation.current++;
            setUrl("");
            change("");
          }}
        >
          Remove
        </Button>
      )}
      <input
        hidden
        type="file"
        accept="image/png,image/jpeg"
        ref={input}
        onChange={(e) => {
          void choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function ProfileSection({
  s,
  request,
}: {
  s: SchoolConfig;
  request: () => void;
}) {
  const fields: Partial<Record<keyof Profile, string>> = {
    address: "School address",
    city: "City",
    state: "State",
    pin: "PIN code",
    phone: "Official contact number",
    email: "Official email",
    website: "Website (optional)",
    signatory: "Authorized signatory",
    designation: "Designation",
  };
  return (
    <Editor initial={s.profile} version={s.version} save={saveProfile}>
      {(p, set) => (
        <>
          <Card
            title="School identity"
            hint="Public details used on school-issued financial documents."
          >
            <Logo value={p.logo} change={(logo) => set({ ...p, logo })} />
            <Row
              title={s.profile.name}
              detail={"Official school name · " + schoolId}
            >
              <Button onClick={request}>Request name change</Button>
            </Row>
          </Card>
          <Card title="Contact & address">
            <div className="set-grid">
              {Object.entries(fields)
                .slice(0, 7)
                .map(([k, title]) => (
                  <Field key={k} title={title}>
                    <input
                      value={p[k as keyof Profile]}
                      type={
                        k === "email"
                          ? "email"
                          : k === "website"
                            ? "url"
                            : "text"
                      }
                      onChange={(e) => set({ ...p, [k]: e.target.value })}
                    />
                  </Field>
                ))}
            </div>
          </Card>
          <Card title="Document signatory">
            <div className="set-grid">
              {Object.entries(fields)
                .slice(7)
                .map(([k, title]) => (
                  <Field key={k} title={title}>
                    <input
                      value={p[k as keyof Profile]}
                      onChange={(e) => set({ ...p, [k]: e.target.value })}
                    />
                  </Field>
                ))}
            </div>
          </Card>
        </>
      )}
    </Editor>
  );
}
