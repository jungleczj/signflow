"use client";

import {
  MerchantContactsLookup,
  type MerchantContactsLookupProps,
} from "./merchant-contacts-lookup";

export function DirectoryContactsLookup(props: MerchantContactsLookupProps) {
  return <MerchantContactsLookup {...props} directory />;
}
