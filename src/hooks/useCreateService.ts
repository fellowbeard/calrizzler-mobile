import { useRef, useState } from "react";

import { apiFetch, ApiError, errorMessage } from "@/api/client";

import type { Service } from "@/types/service";

type CreateServiceInput = {
  title: string;
  price: string;
  duration_minutes: string;
  description: string;
};

const FIELD_LABELS: Record<string, string> = {
  title: "Service name",
  price: "Price",
  duration_minutes: "Duration",
  description: "Description",
};

export function useCreateService() {
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const savingRef = useRef(false);

  async function createService(input: CreateServiceInput) {
    if (savingRef.current) return null;

    setError("");

    const normalizedPrice = input.price.trim();

    if (
      !/^\d+(\.\d{1,2})?$/.test(normalizedPrice) ||
      !Number.isFinite(Number(normalizedPrice))
    ) {
      setError("Please enter a valid price (e.g. 25.00).");

      return null;
    }

    savingRef.current = true;
    setIsSaving(true);

    try {
      return await apiFetch<Service>("/api/v1/services", {
        method: "POST",
        body: JSON.stringify({
          service: {
            title: input.title.trim(),
            price: Number(normalizedPrice),
            duration_minutes: Number(input.duration_minutes),
            description: input.description,
          },
        }),
      });
    } catch (requestError) {
      if (requestError instanceof ApiError) {
        const messages = Object.entries(requestError.details ?? {}).flatMap(
          ([field, details]) =>
            details.map(({ message }) => {
              if (field === "title" && message === "has already been taken") {
                return "A service with that name already exists.";
              }

              const label = FIELD_LABELS[field] ?? field;

              return `${label} ${message.replace(/\.$/, "")}.`;
            })
        );

        setError(
          messages.length
            ? messages.join(" ")
            : errorMessage(requestError, "Unable to create service.")
        );
      } else {
        setError(errorMessage(requestError, "Unable to create service."));
      }

      return null;
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  return {
    createService,
    error,
    isSaving,
  };
}
