"use client";

import { useEffect, useState } from "react";

export type SiteLanguage = "en" | "es";

const STORAGE_KEY = "signflow-language";
const LANGUAGE_EVENT = "signflow-language-change";

const DICTIONARY = {
  en: {
    navHome: "Home",
    navOpportunities: "Opportunities",
    navProjects: "Projects",
    navArtwork: "Artwork",
    navTemplates: "Templates",
    navSettings: "Settings",
    navMore: "More",
    navHelp: "Help & support",
    workspaceActive: "Active workspace",
    workspaceChecking: "Checking workspace",
    workspaceNone: "No workspace yet",
    workspacePublic: "Public workspace",
    publicVisitor: "Public visitor",
    livePublicData: "Live public data",
    signIn: "Sign in",
    signedIn: "Signed in",
    noWorkspaceYet: "No workspace yet",
    createWorkspace: "Create workspace",
    signOut: "Sign out",
    tabOrganization: "Organization",
    tabPreferences: "Preferences",
    tabSiteSurveys: "Site Surveys",
    tabSignCodes: "Sign Codes",
    tabDiagrams: "Diagrams",
    tabPricing: "Pricing",
    tabBilling: "Billing",
    tabAccount: "Account",
    settingsSections: "Settings sections",
    billingTitle: "Billing",
    billingDesc: "Subscription, receipts, usage, and billing contacts.",
    billingNote:
      "Billing is managed by your workspace administrator. Contact support for plan changes and invoices.",
    signCodesTitle: "Sign Codes",
    signCodesDesc: "Local code sources and review defaults.",
    signCodesNote:
      "Sign-code sources are configured per project during survey. Workspace-level code defaults are managed by your administrator.",
    workspaceTitle: "Workspace",
    workspaceDesc:
      "Manage your organization identity and brand used across proposals.",
    organization: "Organization",
    yourAccess: "Your access",
    admin: "Admin",
    readOnly: "Read only",
    organizationDetails: "Organization Details",
    organizationDetailsDesc: "Update the information used across your workspace.",
    companyInformation: "Company Information",
    companyInformationHint: "Shown on proposals and responses.",
    companyName: "Company Name",
    organizationEmail: "Organization Email",
    companyPhone: "Company Phone",
    companyAddress: "Company Address",
    website: "Website",
    branding: "Branding",
    brandingHint: "Logo and brand color applied to proposals and documents.",
    logo: "Logo",
    uploadLogo: "Upload Logo",
    remove: "Remove",
    brandColor: "Brand Color",
    saveChanges: "Save changes",
    saving: "Saving…",
    saved: "Saved",
    saveFailed: "Save failed",
    loadingSettings: "Loading settings…",
    teamAccess: "Team Access",
    teamAccessDesc:
      "View members, adjust roles, and manage invitations from inside your workspace.",
    teamMembers: "Team Members",
    teamMembersHint:
      "View everyone in your organization and manage access levels.",
    owner: "Owner",
    inviteTeamMembers: "Invite Team Members",
    inviteHint: "Send email invitations and assign roles before teammates join.",
    invite: "Invite",
    invitePlaceholder: "teammate@company.com",
    sendInvitation: "Send invitation",
    sending: "Sending…",
    noTeamMembers: "No team members to display.",
    roleUpdateFailed: "Could not update the role.",
    removeFailed: "Could not remove the member.",
    inviteFailed: "Could not send the invitation.",
    inviteEmailFailed:
      "Teammate added, but the invitation email could not be delivered. Ask them to sign in with this email.",
    seatsFull: "All team seats are in use. Remove a member to invite more, or upgrade your plan.",
    seatsFullUpgrade: "Compare plans & upgrade",
    inviteRequiresPlan:
      "Inviting teammates requires a paid plan. Your workspace is limited to one seat.",
    upgradeRequiredTitle: "Upgrade to continue",
    upgradeRequiredBody:
      "This feature is included in a paid plan. Upgrade your subscription to unlock it.",
    upgradeCta: "See plans & upgrade",
    upgradeLater: "Not now",
    yourRole: "Your role",
    manageMembersRestricted:
      "Only the workspace owner and admins can invite members or change roles.",
    joined: "Joined",
    appearance: "Appearance",
    appearanceDesc:
      "Choose how your workspace looks. This only affects your device.",
    light: "Light",
    lightDesc: "A clean, bright interface",
    dark: "Dark",
    darkDesc: "Easy on the eyes in low light",
    system: "System",
    systemDesc: "Follows your device settings",
    language: "Language",
    languageDesc:
      "Choose the language your workspace uses for your experience.",
    englishNative: "English",
    englishSub: "English",
    englishDesc: "Use English for app navigation and interface text.",
    spanishNative: "Español",
    spanishSub: "Spanish",
    spanishDesc: "Usar español para la navegación y los textos de la interfaz.",
    email: "Email",
    emailDesc: "Product updates we send to your inbox.",
    newsletterTitle: "Vuely Weekly newsletter",
    newsletterDesc: "A short email when we ship new features. Unsubscribe anytime.",
    surveyors: "Surveyors",
    surveyorsDesc:
      "Add an email to make a Surveyor available for Project assignment.",
    ownerAdmin: "Owner / Admin",
    surveyorEmail: "Surveyor email",
    surveyorPlaceholder: "surveyor@example.com",
    addSurveyor: "Add Surveyor",
    surveyorNote:
      "This adds a roster email only. It does not send an invitation or create a login.",
    availableForProjects: "Available for Projects",
    disabled: "Disabled",
    disable: "Disable",
    restore: "Restore",
    surveyorsSignIn:
      "Sign in with an active workspace to view Surveyors.",
    loadingSurveyors: "Loading Surveyors…",
    noSurveyors: "No Surveyors have been added.",
    surveyorAdded: "was added to the organization Surveyor list.",
    surveyorNow: "is now",
    surveyorLoadFailed: "Surveyors could not be loaded.",
    surveyorAddFailed: "Surveyor could not be added.",
    surveyorStatusFailed: "Surveyor status could not be changed.",
    surveyorAdminOnly:
      "Only an organization owner or admin can change Surveyors.",
    surveyorExists: "That Surveyor email is already in the organization.",
    surveyorConflict:
      "This Surveyor changed elsewhere. Reload and try again.",
    trace: "Trace",
  },
  es: {
    navHome: "Inicio",
    navOpportunities: "Oportunidades",
    navProjects: "Proyectos",
    navArtwork: "Galería",
    navTemplates: "Plantillas",
    navSettings: "Configuración",
    navMore: "Más",
    navHelp: "Ayuda y soporte",
    workspaceActive: "Espacio de trabajo activo",
    workspaceChecking: "Comprobando el espacio",
    workspaceNone: "Aún sin espacio de trabajo",
    workspacePublic: "Espacio público",
    publicVisitor: "Visitante público",
    livePublicData: "Datos públicos en vivo",
    signIn: "Iniciar sesión",
    signedIn: "Sesión iniciada",
    noWorkspaceYet: "Aún sin espacio de trabajo",
    createWorkspace: "Crear espacio",
    signOut: "Cerrar sesión",
    tabOrganization: "Organización",
    tabPreferences: "Preferencias",
    tabSiteSurveys: "Encuestas de obra",
    tabSignCodes: "Códigos de letreros",
    tabDiagrams: "Diagramas",
    tabPricing: "Precios",
    tabBilling: "Facturación",
    tabAccount: "Cuenta",
    settingsSections: "Secciones de configuración",
    billingTitle: "Facturación",
    billingDesc: "Suscripción, recibos, uso y contactos de facturación.",
    billingNote:
      "La facturación la gestiona el administrador de tu espacio. Contacta con soporte para cambios de plan y facturas.",
    signCodesTitle: "Códigos de letreros",
    signCodesDesc: "Fuentes de códigos locales y valores de revisión.",
    signCodesNote:
      "Las fuentes de códigos se configuran por proyecto durante la encuesta. Los valores predeterminados los gestiona tu administrador.",
    workspaceTitle: "Espacio de trabajo",
    workspaceDesc:
      "Gestiona la identidad y la marca de tu organización usadas en las propuestas.",
    organization: "Organización",
    yourAccess: "Tu acceso",
    admin: "Administrador",
    readOnly: "Solo lectura",
    organizationDetails: "Detalles de la organización",
    organizationDetailsDesc:
      "Actualiza la información usada en tu espacio de trabajo.",
    companyInformation: "Información de la empresa",
    companyInformationHint: "Se muestra en propuestas y respuestas.",
    companyName: "Nombre de la empresa",
    organizationEmail: "Correo de la organización",
    companyPhone: "Teléfono de la empresa",
    companyAddress: "Dirección de la empresa",
    website: "Sitio web",
    branding: "Marca",
    brandingHint:
      "Logotipo y color de marca aplicados a propuestas y documentos.",
    logo: "Logotipo",
    uploadLogo: "Subir logotipo",
    remove: "Quitar",
    brandColor: "Color de marca",
    saveChanges: "Guardar cambios",
    saving: "Guardando…",
    saved: "Guardado",
    saveFailed: "Error al guardar",
    loadingSettings: "Cargando configuración…",
    teamAccess: "Acceso del equipo",
    teamAccessDesc:
      "Consulta miembros, ajusta roles y gestiona invitaciones desde tu espacio de trabajo.",
    teamMembers: "Miembros del equipo",
    teamMembersHint:
      "Consulta a todos en tu organización y gestiona los niveles de acceso.",
    owner: "Propietario",
    inviteTeamMembers: "Invitar miembros",
    inviteHint:
      "Envía invitaciones por correo y asigna roles antes de que se unan.",
    invite: "Invitar",
    invitePlaceholder: "companero@empresa.com",
    sendInvitation: "Enviar invitación",
    sending: "Enviando…",
    noTeamMembers: "No hay miembros para mostrar.",
    roleUpdateFailed: "No se pudo actualizar el rol.",
    removeFailed: "No se pudo eliminar el miembro.",
    inviteFailed: "No se pudo enviar la invitación.",
    inviteEmailFailed:
      "Compañero añadido, pero no se pudo entregar el correo de invitación. Pídele que inicie sesión con este correo.",
    seatsFull: "Todos los puestos están en uso. Elimina un miembro para invitar a más, o mejora tu plan.",
    seatsFullUpgrade: "Comparar planes y mejorar",
    inviteRequiresPlan:
      "Invitar compañeros requiere un plan de pago. Tu espacio está limitado a un puesto.",
    upgradeRequiredTitle: "Mejora para continuar",
    upgradeRequiredBody:
      "Esta función está incluida en un plan de pago. Mejora tu suscripción para desbloquearla.",
    upgradeCta: "Ver planes y mejorar",
    upgradeLater: "Ahora no",
    yourRole: "Tu rol",
    manageMembersRestricted:
      "Solo el propietario y los administradores pueden invitar miembros o cambiar roles.",
    joined: "Se unió el",
    appearance: "Apariencia",
    appearanceDesc:
      "Elige cómo se ve tu espacio de trabajo. Solo afecta a este dispositivo.",
    light: "Claro",
    lightDesc: "Una interfaz limpia y brillante",
    dark: "Oscuro",
    darkDesc: "Cómodo a la vista con poca luz",
    system: "Sistema",
    systemDesc: "Sigue la configuración de tu dispositivo",
    language: "Idioma",
    languageDesc: "Elige el idioma que usa tu espacio de trabajo.",
    englishNative: "English",
    englishSub: "Inglés",
    englishDesc: "Usa inglés para la navegación y los textos de la interfaz.",
    spanishNative: "Español",
    spanishSub: "Español",
    spanishDesc: "Usar español para la navegación y los textos de la interfaz.",
    email: "Correo",
    emailDesc: "Novedades del producto que enviamos a tu bandeja.",
    newsletterTitle: "Boletín semanal de Vuely",
    newsletterDesc:
      "Un correo breve cuando lanzamos funciones. Cancela cuando quieras.",
    surveyors: "Topógrafos",
    surveyorsDesc:
      "Añade un correo para que un Topógrafo esté disponible en proyectos.",
    ownerAdmin: "Propietario / Admin",
    surveyorEmail: "Correo del Topógrafo",
    surveyorPlaceholder: "topografo@ejemplo.com",
    addSurveyor: "Añadir Topógrafo",
    surveyorNote:
      "Esto solo añade un correo al listado. No envía una invitación ni crea un acceso.",
    availableForProjects: "Disponible para proyectos",
    disabled: "Desactivado",
    disable: "Desactivar",
    restore: "Restaurar",
    surveyorsSignIn:
      "Inicia sesión con un espacio activo para ver los Topógrafos.",
    loadingSurveyors: "Cargando Topógrafos…",
    noSurveyors: "No se han añadido Topógrafos.",
    surveyorAdded: "se añadió a la lista de Topógrafos de la organización.",
    surveyorNow: "ahora está",
    surveyorLoadFailed: "No se pudieron cargar los Topógrafos.",
    surveyorAddFailed: "No se pudo añadir el Topógrafo.",
    surveyorStatusFailed: "No se pudo cambiar el estado del Topógrafo.",
    surveyorAdminOnly:
      "Solo el propietario o un administrador puede cambiar los Topógrafos.",
    surveyorExists: "Ese correo ya está en la organización.",
    surveyorConflict:
      "Este Topógrafo cambió en otro lugar. Recarga e inténtalo de nuevo.",
    trace: "Traza",
  },
} as const;

export type TranslationKey = keyof typeof DICTIONARY.en;

export function readSiteLanguage(): SiteLanguage {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "es") return saved;
  } catch {
    // Fall back to English when storage is unavailable.
  }
  return "en";
}

export function setSiteLanguage(language: SiteLanguage) {
  document.documentElement.lang = language;
  try {
    window.localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Keep the in-page language when storage is unavailable.
  }
  window.dispatchEvent(
    new CustomEvent<SiteLanguage>(LANGUAGE_EVENT, { detail: language }),
  );
}

export function translate(language: SiteLanguage, key: TranslationKey): string {
  const table: Readonly<Record<TranslationKey, string>> = DICTIONARY[language];
  return table[key] ?? DICTIONARY.en[key];
}

export function useSiteLanguage(): Readonly<{
  language: SiteLanguage;
  t: (key: TranslationKey) => string;
}> {
  const [language, setLanguage] = useState<SiteLanguage>("en");

  useEffect(() => {
    const sync = () => setLanguage(readSiteLanguage());
    const onCustom = (event: Event) => {
      const detail = (event as CustomEvent<SiteLanguage>).detail;
      if (detail === "en" || detail === "es") setLanguage(detail);
    };
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(LANGUAGE_EVENT, onCustom);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(LANGUAGE_EVENT, onCustom);
    };
  }, []);

  return { language, t: (key) => translate(language, key) };
}
