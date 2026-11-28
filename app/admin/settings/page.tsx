/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @next/next/no-img-element */
// app/admin/settings/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Flame,
  SprayCan,
  Loader2,
  Plus,
  Pencil,
  Trash2,
  Package,
  ImagePlus,
  X,
} from "lucide-react";
import { client as sanityClient } from "@/lib/sanity";
import { Button } from "@/components/ui/button";

interface CustomAddon {
  _key: string;
  title: string;
  description: string;
  price: number;
  isActive: boolean;
  imageRef?: string;
  imageUrl?: string;
}

interface Settings {
  _id: string;
  freeSocksOffer: boolean;
  shoeCleanerAddon: boolean;
}

interface Draft {
  _key?: string;
  title: string;
  description: string;
  price: string;
  isActive: boolean;
  imageRef?: string;
  imageUrl?: string;
}

const EMPTY_DRAFT: Draft = {
  title: "",
  description: "",
  price: "",
  isActive: true,
};

const newKey = () => Math.random().toString(36).slice(2, 12);

const toSanity = (a: CustomAddon) => ({
  _key: a._key,
  _type: "customAddon",
  title: a.title,
  description: a.description,
  price: a.price,
  isActive: a.isActive,
  ...(a.imageRef
    ? { image: { _type: "image", asset: { _type: "reference", _ref: a.imageRef } } }
    : {}),
});

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [addons, setAddons] = useState<CustomAddon[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      let data = await sanityClient.fetch<
        Settings & { customAddons?: any[] }
      >(
        `*[_type == "settings"][0]{
          _id,
          freeSocksOffer,
          shoeCleanerAddon,
          customAddons[]{
            _key,
            title,
            description,
            price,
            isActive,
            "imageRef": image.asset._ref,
            "imageUrl": image.asset->url + "?w=160&h=160&auto=format&q=80&fit=crop"
          }
        }`
      );
      if (!data) {
        // Create the singleton settings doc if it doesn't exist yet
        const created = await sanityClient.create({
          _type: "settings",
          title: "Global Settings",
          freeSocksOffer: false,
          shoeCleanerAddon: false,
          customAddons: [],
        });
        data = created as unknown as Settings & { customAddons?: any[] };
      }
      setSettings(data);
      setAddons(
        (data.customAddons ?? []).map((a: any) => ({
          _key: a._key,
          title: a.title ?? "",
          description: a.description ?? "",
          price: Number(a.price) || 0,
          isActive: a.isActive !== false,
          imageRef: a.imageRef || undefined,
          imageUrl: a.imageUrl || undefined,
        }))
      );
    } catch (error) {
      console.error("Error fetching settings:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  const toggleSetting = useCallback(
    async (key: "freeSocksOffer" | "shoeCleanerAddon") => {
      if (!settings) return;
      const newValue = !settings[key];
      setSettings({ ...settings, [key]: newValue });
      setSaving(true);
      try {
        await sanityClient.patch(settings._id).set({ [key]: newValue }).commit();
      } catch (error) {
        console.error("Error updating setting:", error);
        alert("Failed to update setting");
        setSettings({ ...settings, [key]: !newValue });
      } finally {
        setSaving(false);
      }
    },
    [settings]
  );

  // Writes the whole add-ons array. Returns true on success.
  const persistAddons = useCallback(
    async (next: CustomAddon[]): Promise<boolean> => {
      if (!settings) return false;
      setSaving(true);
      try {
        await sanityClient
          .patch(settings._id)
          .set({ customAddons: next.map(toSanity) })
          .commit();
        setAddons(next);
        return true;
      } catch (error) {
        console.error("Error saving add-ons:", error);
        alert("Failed to save add-ons");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [settings]
  );

  const toggleAddonActive = async (key: string) => {
    const next = addons.map((a) =>
      a._key === key ? { ...a, isActive: !a.isActive } : a
    );
    await persistAddons(next);
  };

  const deleteAddon = async (key: string) => {
    if (!confirm("Delete this add-on?")) return;
    await persistAddons(addons.filter((a) => a._key !== key));
  };

  const openNew = () => {
    setFormError("");
    setDraft({ ...EMPTY_DRAFT });
  };

  const openEdit = (a: CustomAddon) => {
    setFormError("");
    setDraft({
      _key: a._key,
      title: a.title,
      description: a.description,
      price: String(a.price),
      isActive: a.isActive,
      imageRef: a.imageRef,
      imageUrl: a.imageUrl,
    });
  };

  const handleImage = async (file?: File | null) => {
    if (!file || !draft) return;
    setUploading(true);
    setFormError("");
    try {
      const asset = await sanityClient.assets.upload("image", file, {
        filename: file.name,
      });
      setDraft((d) =>
        d
          ? {
              ...d,
              imageRef: asset._id,
              imageUrl: `${asset.url}?w=160&h=160&auto=format&q=80&fit=crop`,
            }
          : d
      );
    } catch (error) {
      console.error("Image upload failed:", error);
      setFormError("Image upload failed. Try again.");
    } finally {
      setUploading(false);
    }
  };

  const saveDraft = async () => {
    if (!draft) return;
    const title = draft.title.trim();
    const price = Number(draft.price);
    if (!title) return setFormError("Title is required");
    if (draft.price === "" || Number.isNaN(price) || price < 0)
      return setFormError("Enter a valid price");

    const item: CustomAddon = {
      _key: draft._key ?? newKey(),
      title,
      description: draft.description.trim(),
      price,
      isActive: draft.isActive,
      imageRef: draft.imageRef,
      imageUrl: draft.imageUrl,
    };

    const next = draft._key
      ? addons.map((a) => (a._key === draft._key ? item : a))
      : [...addons, item];

    const ok = await persistAddons(next);
    if (ok) setDraft(null);
  };

  if (loading || !settings) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6 md:p-4 min-h-screen bg-white rounded-t-3xl">
      {/* <div className="flex items-center justify-between p-2 md:p-4">
        <div>
          <h1 className="text-4xl text-secondary font-bold tracking-tighter">Footex</h1>
          <p className="text-xs md:text-sm text-gray-50 bg-secondary px-2 p-1 rounded tracking-tight font-semibold">
            Site Settings
          </p>
        </div>
        {saving && (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Saving...
          </span>
        )}
      </div> */}

      <div className="bg-white rounded-3xl p-4 md:p-6 space-y-4">
        {saving && (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Saving...
          </span>
        )}

        {/* Free Socks Offer */}
        <div className="flex items-center justify-between gap-4 p-4 rounded-2xl border">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-red-600 via-orange-500 to-yellow-400">
              <Flame className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold">Free Socks Offer</p>
              <p className="text-xs text-muted-foreground">
                Show free flame socks offer across the storefront and checkout
              </p>
            </div>
          </div>
          <button
            onClick={() => toggleSetting("freeSocksOffer")}
            className={`relative shrink-0 w-12 h-7 rounded-full transition-colors ${
              settings.freeSocksOffer ? "bg-green-600" : "bg-gray-300"
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 h-6 w-6 bg-white rounded-full shadow transition-transform ${
                settings.freeSocksOffer ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* Shoe Cleaner Addon */}
        <div className="flex items-center justify-between gap-4 p-4 rounded-2xl border">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-purple-600 to-cyan-500">
              <SprayCan className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold">Shoe Cleaner Addon</p>
              <p className="text-xs text-muted-foreground">
                Allow customers to add the premium shoe cleaner at checkout
              </p>
            </div>
          </div>
          <button
            onClick={() => toggleSetting("shoeCleanerAddon")}
            className={`relative shrink-0 w-12 h-7 rounded-full transition-colors ${
              settings.shoeCleanerAddon ? "bg-green-600" : "bg-gray-300"
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 h-6 w-6 bg-white rounded-full shadow transition-transform ${
                settings.shoeCleanerAddon ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* Custom Add-ons */}
        <div className="p-4 rounded-2xl border space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-bold">Custom Add-ons</p>
              <p className="text-xs text-muted-foreground">
                Extra items customers can add at checkout
              </p>
            </div>
            {!draft && (
              <Button
                size="sm"
                onClick={openNew}
                className="rounded-full gap-1.5 shrink-0"
              >
                <Plus className="h-4 w-4" /> Add
              </Button>
            )}
          </div>

          {addons.length === 0 && !draft && (
            <p className="text-xs text-muted-foreground py-4 text-center">
              No custom add-ons yet.
            </p>
          )}

          {addons.map((a) => (
            <div
              key={a._key}
              className={`flex items-center gap-3 rounded-xl border p-3 ${
                a.isActive ? "" : "opacity-60"
              }`}
            >
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-muted flex items-center justify-center">
                {a.imageUrl ? (
                  <img
                    src={a.imageUrl}
                    alt={a.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Package className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate">{a.title}</p>
                <p className="text-xs text-muted-foreground">
                  ₹{a.price}
                  {a.isActive ? "" : " • Inactive"}
                </p>
              </div>
              <button
                onClick={() => toggleAddonActive(a._key)}
                aria-label="Toggle active"
                className={`relative shrink-0 w-10 h-6 rounded-full transition-colors ${
                  a.isActive ? "bg-green-600" : "bg-gray-300"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-5 w-5 bg-white rounded-full shadow transition-transform ${
                    a.isActive ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
              <button
                onClick={() => openEdit(a)}
                aria-label="Edit"
                className="p-2 rounded-lg hover:bg-muted"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                onClick={() => deleteAddon(a._key)}
                aria-label="Delete"
                className="p-2 rounded-lg hover:bg-red-50 text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}

          {/* Add / Edit form */}
          {draft && (
            <div className="rounded-xl border bg-muted/30 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">
                  {draft._key ? "Edit add-on" : "New add-on"}
                </p>
                <button
                  onClick={() => setDraft(null)}
                  aria-label="Close"
                  className="p-1 rounded hover:bg-muted"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-3">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-muted flex items-center justify-center">
                  {uploading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : draft.imageUrl ? (
                    <img
                      src={draft.imageUrl}
                      alt="Preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Package className="h-6 w-6 text-muted-foreground" />
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-md border bg-background px-3 py-2 text-xs font-medium hover:bg-muted">
                  <ImagePlus className="h-4 w-4" />
                  {draft.imageUrl ? "Change image" : "Upload image"}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => handleImage(e.target.files?.[0])}
                  />
                </label>
                {draft.imageUrl && (
                  <button
                    onClick={() =>
                      setDraft({ ...draft, imageRef: undefined, imageUrl: undefined })
                    }
                    className="text-xs text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>

              <input
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="Title"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
              <textarea
                value={draft.description}
                onChange={(e) =>
                  setDraft({ ...draft, description: e.target.value })
                }
                placeholder="Description"
                rows={3}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={draft.price}
                onChange={(e) => setDraft({ ...draft, price: e.target.value })}
                placeholder="Price (₹)"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={draft.isActive}
                  onChange={(e) =>
                    setDraft({ ...draft, isActive: e.target.checked })
                  }
                />
                Active (visible at checkout)
              </label>

              {formError && (
                <p className="text-xs text-red-600">{formError}</p>
              )}

              <div className="flex gap-2">
                <Button
                  onClick={saveDraft}
                  disabled={saving || uploading}
                  className="flex-1"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Save"
                  )}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setDraft(null)}
                  className="flex-1"
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}