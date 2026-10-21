"use client";

import { useEffect, useRef, useState } from "react";

import {
  loadProjectAddressSuggestions,
  ProjectAddressClientError,
  resolveProjectAddress,
} from "../../src/lib/projects/project-address-client";
import type {
  ProjectAddressSuggestion,
  ResolvedProjectAddress,
} from "../../src/lib/projects/google-places-address";
import { ProjectFieldIcon } from "./project-field-icon";

type AddressLookupState =
  | "IDLE"
  | "LOADING"
  | "READY"
  | "RESOLVING"
  | "ERROR"
  | "UNAVAILABLE"
  | "AUTH_REQUIRED"
  | "WORKSPACE_REQUIRED"
  | "CONFIGURATION"
  | "QUOTA";

export function ProjectAddressAutocomplete({
  id,
  value,
  disabled,
  invalid,
  onValueChange,
  onAddressSelected,
}: Readonly<{
  id: string;
  value: string;
  disabled: boolean;
  invalid: boolean;
  onValueChange: (value: string) => void;
  onAddressSelected: (address: ResolvedProjectAddress) => void;
}>) {
  const [suggestions, setSuggestions] = useState<readonly ProjectAddressSuggestion[]>([]);
  const [state, setState] = useState<AddressLookupState>("IDLE");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const sessionTokenRef = useRef(crypto.randomUUID());
  const requestRef = useRef<AbortController | null>(null);
  const selectedValueRef = useRef<string | null>(null);
  const hasUserInputRef = useRef(false);
  const listboxId = `${id}-suggestions`;

  useEffect(() => {
    requestRef.current?.abort();
    const query = value.trim();
    if (!hasUserInputRef.current) {
      setSuggestions([]);
      setOpen(false);
      setState("IDLE");
      return;
    }
    if (selectedValueRef.current === value) {
      selectedValueRef.current = null;
      hasUserInputRef.current = false;
      setSuggestions([]);
      setOpen(false);
      setState("IDLE");
      return;
    }
    if (disabled || query.length < 2) {
      setSuggestions([]);
      setOpen(false);
      setState("IDLE");
      return;
    }
    const controller = new AbortController();
    requestRef.current = controller;
    const timer = window.setTimeout(() => {
      setState("LOADING");
      setOpen(true);
      void loadProjectAddressSuggestions(query, sessionTokenRef.current, controller.signal)
        .then((next) => {
          setSuggestions(next);
          setActiveIndex(-1);
          setState("READY");
          setOpen(true);
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          setSuggestions([]);
          setState(addressLookupFailureState(error));
          setOpen(true);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [disabled, value]);

  async function selectSuggestion(suggestion: ProjectAddressSuggestion) {
    requestRef.current?.abort();
    setState("RESOLVING");
    setOpen(true);
    try {
      const address = await resolveProjectAddress(suggestion.placeId, sessionTokenRef.current);
      selectedValueRef.current = address.formattedAddress;
      hasUserInputRef.current = false;
      onAddressSelected(address);
      sessionTokenRef.current = crypto.randomUUID();
      setSuggestions([]);
      setActiveIndex(-1);
      setState("IDLE");
      setOpen(false);
    } catch (error) {
      setState(error instanceof ProjectAddressClientError && error.status === 422
        ? "ERROR"
        : addressLookupFailureState(error));
      setOpen(true);
    }
  }

  function moveActive(delta: number) {
    if (!suggestions.length) return;
    setOpen(true);
    setActiveIndex((current) => {
      if (current < 0) return delta > 0 ? 0 : suggestions.length - 1;
      return (current + delta + suggestions.length) % suggestions.length;
    });
  }

  return (
    <span className="project-address-combobox">
      <input
        id={id}
        name="projectAddress"
        role="combobox"
        value={value}
        autoComplete="off"
        placeholder="123 Main Street, City, ST 12345"
        disabled={disabled}
        required
        aria-autocomplete="list"
        aria-controls={listboxId}
        aria-expanded={open}
        aria-activedescendant={activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined}
        aria-invalid={invalid}
        onChange={(event) => {
          requestRef.current?.abort();
          selectedValueRef.current = null;
          hasUserInputRef.current = true;
          setSuggestions([]);
          setActiveIndex(-1);
          setOpen(false);
          setState("IDLE");
          onValueChange(event.target.value);
        }}
        onFocus={() => {
          if (value.trim().length >= 2 && state !== "IDLE") setOpen(true);
        }}
        onBlur={() => window.setTimeout(() => setOpen(false), 100)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            moveActive(1);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            moveActive(-1);
          } else if (event.key === "Enter" && activeIndex >= 0) {
            event.preventDefault();
            const suggestion = suggestions[activeIndex];
            if (suggestion) void selectSuggestion(suggestion);
          } else if (event.key === "Escape") {
            setOpen(false);
            setActiveIndex(-1);
          }
        }}
      />
      {open ? (
        <span className="project-address-menu" id={listboxId} role="listbox" aria-label="Project address suggestions">
          {state === "LOADING" ? <span className="project-address-state" role="status">Searching addresses…</span> : null}
          {state === "RESOLVING" ? <span className="project-address-state" role="status">Loading address…</span> : null}
          {state === "READY" && suggestions.length === 0 ? <span className="project-address-state" role="status">No matching US addresses. Continue typing the complete address.</span> : null}
          {state === "ERROR" ? <span className="project-address-state" role="status">That address could not be confirmed. Continue typing or choose another result.</span> : null}
          {state === "UNAVAILABLE" ? <span className="project-address-state" role="status">Address suggestions are unavailable. You can still enter the complete address manually.</span> : null}
          {state === "AUTH_REQUIRED" ? <span className="project-address-state" role="status">Sign in to search Google addresses. You can still enter the complete address manually.</span> : null}
          {state === "WORKSPACE_REQUIRED" ? <span className="project-address-state" role="status">Join an organization workspace to search addresses.</span> : null}
          {state === "CONFIGURATION" ? <span className="project-address-state" role="status">Google Places API (New) is not enabled or allowed for this key. Enable it in Google Cloud, then retry.</span> : null}
          {state === "QUOTA" ? <span className="project-address-state" role="status">The Google Places quota is currently exhausted. Enter the complete address manually or retry later.</span> : null}
          {suggestions.map((suggestion, index) => (
            <button
              id={`${listboxId}-${index}`}
              key={suggestion.placeId}
              type="button"
              role="option"
              aria-selected={activeIndex === index}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => void selectSuggestion(suggestion)}
            >
              <ProjectFieldIcon name="pin" />
              <span><strong>{suggestion.primaryText}</strong>{suggestion.secondaryText ? <small>{suggestion.secondaryText}</small> : null}</span>
            </button>
          ))}
          <span className="project-address-attribution" translate="no">Google Maps</span>
        </span>
      ) : null}
    </span>
  );
}

function addressLookupFailureState(error: unknown): AddressLookupState {
  if (!(error instanceof ProjectAddressClientError)) return "ERROR";
  if (error.status === 401) return "AUTH_REQUIRED";
  if (error.status === 403) return "WORKSPACE_REQUIRED";
  if (error.code === "ADDRESS_AUTOCOMPLETE_PROVIDER_NOT_CONFIGURED") return "CONFIGURATION";
  if (error.code === "ADDRESS_AUTOCOMPLETE_QUOTA_EXCEEDED") return "QUOTA";
  return error.status === 503 ? "UNAVAILABLE" : "ERROR";
}
