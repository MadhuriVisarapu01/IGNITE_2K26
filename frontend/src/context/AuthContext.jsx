import React, { createContext, useContext, useEffect, useState } from "react";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { auth, isFirebaseConfigured } from "../config/firebase";
import { api } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("raksha_user");
    return saved ? JSON.parse(saved) : null;
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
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

  const loginFirebase = async ({ email, password, isSignUp = false }) => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error("Firebase Web SDK is not configured in .env");
    }
    const cred = isSignUp
      ? await createUserWithEmailAndPassword(auth, email, password)
      : await signInWithEmailAndPassword(auth, email, password);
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
