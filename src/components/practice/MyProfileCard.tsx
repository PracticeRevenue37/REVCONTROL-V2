import { useEffect, useRef, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Alert, Button, Card, Field, Input, Select, Spinner } from "@/components/ui";
import { validNpi, NPI_ERROR } from "@/lib/npi";
import { SPECIALTIES } from "@/lib/constants";

type Details = {
  title: string;
  credentials: string;
  specialty: string;
  npi: string;
  license: string;
  bio: string;
  avatar: string;
};
const EMPTY: Details = {
  title: "",
  credentials: "",
  specialty: "",
  npi: "",
  license: "",
  bio: "",
  avatar: "",
};

/** Shrink a picture to a small square JPEG so it can be saved with the account. */
function shrink(file: File, size = 160): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const s = Math.min(img.width, img.height);
      c.getContext("2d")!.drawImage(
        img,
        (img.width - s) / 2,
        (img.height - s) / 2,
        s,
        s,
        0,
        0,
        size,
        size,
      );
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => reject(new Error("That file isn't a picture we can read."));
    img.src = URL.createObjectURL(file);
  });
}

export function MyProfileCard() {
  const { ctx, refresh } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [origEmail, setOrigEmail] = useState("");
  const [d, setD] = useState<Details>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      const user = u.user;
      if (!user) {
        setLoading(false);
        return;
      }
      const { data: p } = await supabase
        .from("profiles")
        .select("full_name,phone")
        .eq("id", user.id)
        .maybeSingle();
      const m = (user.user_metadata ?? {}) as Record<string, unknown>;
      const s = (k: string) => (typeof m[k] === "string" ? (m[k] as string) : "");
      setName((p?.full_name as string | null) ?? s("full_name"));
      setPhone((p?.phone as string | null) ?? s("phone"));
      setEmail(user.email ?? "");
      setOrigEmail(user.email ?? "");
      setD({
        title: s("title"),
        credentials: s("credentials"),
        specialty: s("doctor_specialty"),
        npi: s("npi"),
        license: s("license"),
        bio: s("bio"),
        avatar: s("avatar_url"),
      });
      setLoading(false);
    })();
  }, []);

  const set = (k: keyof Details) => (v: string) => setD((x) => ({ ...x, [k]: v }));

  const pick = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/"))
      return setMsg({ kind: "error", text: "Please choose a picture (JPG or PNG)." });
    if (f.size > 8 * 1024 * 1024)
      return setMsg({ kind: "error", text: "Please choose a picture under 8 MB." });
    try {
      set("avatar")(await shrink(f));
      setMsg(null);
    } catch (e) {
      setMsg({ kind: "error", text: errorText(e) });
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (!name.trim()) return setMsg({ kind: "error", text: "Please enter your full name." });
    if (d.npi && !validNpi(d.npi)) return setMsg({ kind: "error", text: NPI_ERROR });
    const nextEmail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(nextEmail))
      return setMsg({ kind: "error", text: "Please enter a valid email." });
    setBusy(true);
    let profileSaved = false;
    try {
      const { error: pe } = await supabase
        .from("profiles")
        .update({ full_name: name.trim(), phone: phone.trim() || null })
        .eq("id", ctx!.user_id);
      if (pe) throw pe;
      profileSaved = true;
      const emailChanged = nextEmail.toLowerCase() !== origEmail.trim().toLowerCase();
      const { error: ue } = await supabase.auth.updateUser({
        ...(emailChanged ? { email: nextEmail } : {}),
        data: {
          full_name: name.trim(),
          phone: phone.trim(),
          title: d.title.trim(),
          credentials: d.credentials.trim(),
          doctor_specialty: d.specialty.trim(),
          npi: d.npi.trim(),
          license: d.license.trim(),
          bio: d.bio.trim(),
          avatar_url: d.avatar,
        },
      });
      if (ue) throw ue;
      setEmail(nextEmail);
      await refresh();
      setMsg({
        kind: "success",
        text: emailChanged
          ? "Profile saved. Check your current and new email inboxes and click the confirmation link to finish changing your email."
          : "Profile saved.",
      });
    } catch (err) {
      setMsg({
        kind: "error",
        text: profileSaved
          ? "Your name and phone were saved, but your account email or profile details could not be updated. Please try again."
          : errorText(err),
      });
    }
    setBusy(false);
  };

  if (loading)
    return (
      <Card title="My profile">
        <Spinner />
      </Card>
    );
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?";

  return (
    <Card title="My profile" subtitle="Your photo, contact details and doctor information">
      <form onSubmit={save} className="space-y-6">
        <div className="flex flex-wrap items-center gap-4">
          {d.avatar ? (
            <img
              src={d.avatar}
              alt="Your profile photo"
              className="h-24 w-24 rounded-full border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-brand-100 text-2xl font-semibold text-brand-800">
              {initials}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()}>
              {d.avatar ? "Change photo" : "Upload photo"}
            </Button>
            {d.avatar && (
              <Button type="button" variant="ghost" onClick={() => set("avatar")("")}>
                Remove photo
              </Button>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field label="Title (e.g. Dr., Practice Manager)">
            <Input value={d.title} onChange={(e) => set("title")(e.target.value)} />
          </Field>
          <Field label="Email">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Phone">
            <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
        </div>

        <div>
          <h3 className="mb-3 text-base font-semibold">Doctor details</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Credentials (e.g. MD, DO, NP)">
              <Input value={d.credentials} onChange={(e) => set("credentials")(e.target.value)} />
            </Field>
            <Field label="Specialty">
              <Select
                value={d.specialty}
                onChange={(e) => set("specialty")(e.target.value)}
                placeholder="Choose"
                options={
                  d.specialty && !SPECIALTIES.includes(d.specialty)
                    ? [d.specialty, ...SPECIALTIES]
                    : SPECIALTIES
                }
              />
            </Field>
            <Field
              label="Individual NPI (10 digits)"
              error={d.npi && !validNpi(d.npi) ? NPI_ERROR : undefined}
            >
              <Input
                inputMode="numeric"
                maxLength={10}
                value={d.npi}
                onChange={(e) => set("npi")(e.target.value.replace(/\D/g, ""))}
              />
            </Field>
            <Field label="License number">
              <Input value={d.license} onChange={(e) => set("license")(e.target.value)} />
            </Field>
          </div>
          <div className="mt-4">
            <Field label="Short bio">
              <textarea
                rows={4}
                maxLength={1000}
                value={d.bio}
                onChange={(e) => set("bio")(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus:border-brand-600"
              />
            </Field>
          </div>
        </div>

        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <Button type="submit" loading={busy}>
          Save profile
        </Button>
      </form>
    </Card>
  );
}
