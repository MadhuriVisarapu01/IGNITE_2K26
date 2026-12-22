import React, { createContext, useContext, useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db, googleProvider, isFirebaseConfigured } from "../config/firebase";
import { api } from "../services/api";

const AuthContext = createContext(null);

async function syncUserProfileToFirestore(fbUser, requestedRole = "citizen") {
  if (!db || !fbUser) return;
  const userRef = doc(db, "users", fbUser.uid);
  const snap = await getDoc(userRef);
  if (!snap.exists()) {
    await setDoc(userRef, {
      uid: fbUser.uid,
      email: fbUser.email || "",
      name: fbUser.displayName || fbUser.email?.split("@")[0] || "Citizen User",
      role: requestedRole,
      created_at: new Date().toISOString(),
    });
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("raksha_user");
    return saved ? JSON.parse(saved) : null;
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isFirebaseConfigured && auth) {
      const unsub = onAuthStateChanged(auth, async (fbUser) => {
        if (fbUser) {
          try {
            const idToken = await fbUser.getIdToken();
            localStorage.setItem("raksha_token", idToken);
            const me = await api.getMe();
            localStorage.setItem("raksha_user", JSON.stringify(me));
            setUser(me);
          } catch {
            // Keep existing session if backend temporarily unreachable
          }
        }
        setLoading(false);
      });
      return () => unsub();
    }

    const token = localStorage.getItem("raksha_token");
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .getMe()
      .then((me) => {
        setUser(me);
        localStorage.setItem("raksha_user", JSON.stringify(me));
      })
      .catch(() => {
        localStorage.removeItem("raksha_token");
        localStorage.removeItem("raksha_user");
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const loginDemo = async ({ email, name, role }) => {
    const session = await api.demoLogin({ email, name, role });
    localStorage.setItem("raksha_token", session.token);
    localStorage.setItem("raksha_user", JSON.stringify(session.user));
    setUser(session.user);
    return session.user;
  };

  const loginFirebase = async ({ email, password, isSignUp = false, role = "citizen" }) => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error("Firebase Web SDK is not configured in frontend/.env");
    }
    const cred = isSignUp
      ? await createUserWithEmailAndPassword(auth, email, password)
      : await signInWithEmailAndPassword(auth, email, password);
    await syncUserProfileToFirestore(cred.user, role);
    const idToken = await cred.user.getIdToken();
    localStorage.setItem("raksha_token", idToken);
    const me = await api.getMe();
    localStorage.setItem("raksha_user", JSON.stringify(me));
    setUser(me);
    return me;
  };

  const loginWithGoogle = async () => {
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      throw new Error("Firebase Web SDK is not configured in frontend/.env");
    }
    const cred = await signInWithPopup(auth, googleProvider);
    await syncUserProfileToFirestore(cred.user, "citizen");
    const idToken = await cred.user.getIdToken();
    localStorage.setItem("raksha_token", idToken);
    const me = await api.getMe();
    localStorage.setItem("raksha_user", JSON.stringify(me));
    setUser(me);
    return me;
  };

  const logout = async () => {
    if (auth) {
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut errors if demo session
      }
    }
    localStorage.removeItem("raksha_token");
    localStorage.removeItem("raksha_user");
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isFirebaseConfigured,
        loginDemo,
        loginFirebase,
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
