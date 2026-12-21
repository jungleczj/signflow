import React from "react";
import { createRoot } from "react-dom/client";
import { OnboardingForm } from "../../apps/web/app/onboarding/onboarding-form";
import { LoginForm } from "../../apps/web/app/login/login-form";
import styles from "../../apps/web/app/login/login.module.css";
const login = new URLSearchParams(location.search).has("email");
createRoot(document.getElementById("root")!).render(<main className={styles.page}><section className={styles.panel}><p className={styles.eyebrow}>SignFlow</p><h1>{login ? "Sign in to SignFlow" : "Create your workspace"}</h1><p className={styles.intro}>{login ? "Controlled email transport; no messages are sent." : "Add your sign shop, then SignFlow will load the first verified local opportunities."}</p>{login ? <LoginForm /> : <OnboardingForm />}</section></main>);
