/// <reference types="vite/client" />

declare module 'virtual:firebase-auth-config' {
  export interface MinimalFirebaseAuthConfig {
    apiKey: string;
    authDomain: string;
    projectId: string;
    appId: string;
  }

  const firebaseAuthConfig: MinimalFirebaseAuthConfig;
  export default firebaseAuthConfig;
}
