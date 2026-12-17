import SearchResults from "./pages/SearchResults";
import { useState, useEffect, useRef } from "react";
import { Routes, Route, Navigate, useLocation, Link } from "react-router-dom";
import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "./firebase";
import {
  registerUser,
  loginUser,
  logoutUser,
  observeAuthState
} from "./services/authService";

import {
  createUserDocument,
  ensurePublicProfile,
  getPublicProfile
} from "./services/userService";
import Contact from "./pages/Contact";
import AdminRoute from "./components/AdminRoute";
import AdminConsole from "./pages/AdminConsole";
import AppLayout from "./components/layouts/AppLayout";
import Header from "./components/layouts/Header.jsx";
import Home from "./pages/Home";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import CreateClub from "./pages/CreateClub";
import CreatePost from "./pages/CreatePost";
import ExploreClubs from "./pages/ExploreClubs";
import ClubDetails from "./pages/ClubDetails";
import ManageRequests from "./pages/ManageRequests";
import PostDetails from "./pages/PostDetails";
import Profile from "./pages/Profile";
import PublicProfile from "./pages/PublicProfile";
import People from "./pages/People";
import ManageClub from "./pages/ManageClub";
import "./App.css";
import Notifications from "./pages/Notifications";
import { subscribeUserNotifications } from "./services/notificationService";
import { NotifyProvider } from "./context/NotifyContext";

function validateStrongPassword(pwd) {
  const checks = {
    minLength: pwd.length >= 8,
    hasUpper: /[A-Z]/.test(pwd),
    hasLower: /[a-z]/.test(pwd),
    hasNumber: /\d/.test(pwd),
    hasSpecial: /[^A-Za-z0-9]/.test(pwd)
  };

  const isStrong =
    checks.minLength &&
    checks.hasUpper &&
    checks.hasLower &&
    checks.hasNumber &&
    checks.hasSpecial;

  return { checks, isStrong };
}

function App() {
  const location = useLocation();

  const isLogin = location.pathname === "/login";
  const isAdminRoute = location.pathname.startsWith("/admin");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);

  const [user, setUser] = useState(null);
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("error"); // "error" | "success"
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetSending, setResetSending] = useState(false);
  const [unreadNotifs, setUnreadNotifs] = useState(0);

  const passwordInputRef = useRef(null);
  const blurTimeoutRef = useRef(null);

  const [theme, setTheme] = useState(() => {
    return localStorage.getItem("ec-theme") || "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("ec-theme", theme);
  }, [theme]);

  useEffect(() => {
    return () => {
      if (blurTimeoutRef.current) {
        window.clearTimeout(blurTimeoutRef.current);
      }
    };
  }, []);

  function handleToggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  useEffect(() => {
    if (!user?.uid) {
      setUnreadNotifs(0);
      return;
    }

    const unsubscribe = subscribeUserNotifications(
      user.uid,
      (list) => {
        const count = Array.isArray(list)
          ? list.filter((item) => !item.isRead).length
          : 0;
        setUnreadNotifs(count);
      },
      () => {
        setUnreadNotifs(0);
      }
    );

    return () => unsubscribe();
  }, [user?.uid]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setMobileMenuOpen(false);
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const unsubscribe = observeAuthState((currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);

      if (currentUser) {
        if (currentUser.displayName) {
          ensurePublicProfile(currentUser).catch((error) => {
            console.error("Erro ao garantir perfil público:", error);
          });
        }

        getPublicProfile(currentUser.uid)
          .then((profileData) => {
            setAvatarUrl(profileData?.photoURL || currentUser.photoURL || null);
          })
          .catch(() => {
            setAvatarUrl(currentUser.photoURL || null);
          });
      } else {
        setAvatarUrl(null);
      }
    });

    return () => unsubscribe();
  }, []);

  function handlePasswordFocus() {
    if (blurTimeoutRef.current) {
      window.clearTimeout(blurTimeoutRef.current);
    }
    setPasswordFocused(true);
  }

  function handlePasswordBlur() {
    blurTimeoutRef.current = window.setTimeout(() => {
      setPasswordFocused(false);
    }, 140);
  }

  async function handleSendPasswordReset(event) {
    event.preventDefault();
    const targetEmail = (resetEmail || email).trim();

    if (!targetEmail) {
      setMessageType("error");
      setMessage(
        "Digite o e-mail da sua conta para enviar o link de recuperação."
      );
      return;
    }

    setResetSending(true);
    setMessage("");

    try {
      auth.languageCode = "pt-BR";
      await sendPasswordResetEmail(auth, targetEmail);
      setMessageType("success");
      setMessage(
        `Enviamos um link de redefinição de senha para ${targetEmail}. Verifique sua caixa de entrada e o spam.`
      );
    } catch (error) {
      console.error("Erro ao enviar e-mail de recuperação:", error);
      setMessageType("error");
      if (
        error.code === "auth/user-not-found" ||
        error.code === "auth/invalid-email"
      ) {
        setMessage("Informe um endereço de e-mail válido.");
      } else if (error.code === "auth/too-many-requests") {
        setMessage(
          "Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente."
        );
      } else {
        setMessage("Não foi possível enviar o e-mail de recuperação agora.");
      }
    } finally {
      setResetSending(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");

    try {
      if (isLogin) {
        const loggedUser = await loginUser(email, password);

        await ensurePublicProfile(loggedUser);

        setUser(loggedUser);
        setMessageType("success");
        setMessage("Login realizado com sucesso!");
      } else {
        const { isStrong } = validateStrongPassword(password);
        if (!isStrong) {
          setPasswordFocused(true);
          passwordInputRef.current?.focus();
          setMessageType("error");
          setMessage(
            "Escolha uma senha forte com pelo menos 8 caracteres, letra maiúscula, minúscula, número e caractere especial."
          );
          return;
        }

        const newUser = await registerUser(name, email, password);

        await createUserDocument(newUser);

        setUser(newUser);
        setMessageType("success");
        setMessage("Conta criada com sucesso!");
      }

      setName("");
      setEmail("");
      setPassword("");
      setPasswordFocused(false);
    } catch (error) {
      console.error(error);
      setMessageType("error");

      if (error.code === "auth/invalid-credential") {
        setMessage(
          "E-mail ou senha incorretos. Confira seus dados e tente novamente."
        );
      } else if (error.code === "auth/user-not-found") {
        setMessage("Não encontramos uma conta com esse e-mail.");
      } else if (error.code === "auth/wrong-password") {
        setMessage("Senha incorreta. Tente novamente.");
      } else if (error.code === "auth/email-already-in-use") {
        setMessage("Este e-mail já está cadastrado.");
      } else if (error.code === "auth/weak-password") {
        setMessage("A senha precisa ter pelo menos 6 caracteres.");
      } else {
        setMessage("Não foi possível realizar a operação. Tente novamente.");
      }
    }
  }

  async function handleLogout() {
    try {
      await logoutUser();
      setUser(null);
      setAvatarUrl(null);
      setMessage("");
    } catch (error) {
      setMessageType("error");
      setMessage("Erro ao sair: " + error.message);
    }
  }

  if (authLoading) {
    return (
      <NotifyProvider>
        <p className="auth-loading">Carregando...</p>
      </NotifyProvider>
    );
  }

  const { checks: passwordChecks } = validateStrongPassword(password);

  const authScreen = user ? (
    <Navigate to="/" />
  ) : (
    <main className="ec-auth-stage">
      <div className="ec-auth-shell">
        <aside className="ec-auth-aside" aria-label="Sobre o EntreClubes">
          <div className="ec-auth-aside-top">
            <span className="ec-auth-aside-mark" aria-hidden="true">
              e
            </span>
            <span className="ec-auth-aside-brand">EntreClubes</span>
          </div>

          <div className="ec-auth-aside-body">
            <span className="ec-auth-aside-eyebrow">
              {isLogin ? "Comunidade Editorial" : "Clubes & Ciclos"}
            </span>
            <h2 className="ec-auth-aside-title">
              {isLogin
                ? "Onde boas histórias encontram boas conversas."
                : "Acompanhe obras no seu ritmo, junto com quem curte o mesmo tema."}
            </h2>
            <p className="ec-auth-aside-desc">
              Participe de clubes de livros, séries, filmes, jogos e música,
              organize ciclos de leitura ou debate e converse sem spoilers
              indesejados.
            </p>
            <div className="ec-auth-aside-pills">
              <span className="ec-auth-aside-pill">Por ciclos</span>
              <span className="ec-auth-aside-pill">Filtro de spoiler</span>
              <span className="ec-auth-aside-pill">Clubes públicos e privados</span>
            </div>
          </div>

          <blockquote className="ec-auth-quote">
            <p>
              “Nós lemos para saber que não estamos sós.”
            </p>
            <footer>— William Nicholson</footer>
          </blockquote>
        </aside>

        <section className="ec-auth-card">
          <span
            className={`ec-auth-badge ${!isLogin ? "is-accent" : ""}`}
          >
            {isLogin ? "Bem-vindo de volta" : "Nova conta"}
          </span>

          <h1 className="ec-auth-title">
            {isLogin ? "Entrar" : "Criar conta"}
          </h1>
          <p className="ec-auth-subtitle">
            {isLogin
              ? "Acesse seus clubes, ciclos ativos e publicações."
              : "Crie sua conta para entrar em clubes, acompanhar ciclos e publicar."}
          </p>

          <form className="ec-auth-form" onSubmit={handleSubmit}>
            {!isLogin && (
              <div className="ec-auth-field">
                <label htmlFor="ec-signup-name">Nome</label>
                <input
                  id="ec-signup-name"
                  type="text"
                  className="ec-auth-input"
                  placeholder="Nome"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </div>
            )}

            <div className="ec-auth-field">
              <label htmlFor="ec-auth-email">E-mail</label>
              <input
                id="ec-auth-email"
                type="email"
                className="ec-auth-input"
                placeholder="E-mail"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (!resetEmail) setResetEmail(event.target.value);
                }}
                required
              />
            </div>

            <div className="ec-auth-field">
              <div className="ec-auth-field-row">
                <label htmlFor="ec-auth-password">Senha</label>
                {isLogin && (
                  <button
                    type="button"
                    className="ec-auth-inline-link"
                    onClick={() => {
                      setForgotPasswordOpen((prev) => !prev);
                      setResetEmail((prev) => prev || email);
                      setMessage("");
                    }}
                  >
                    {forgotPasswordOpen
                      ? "Fechar recuperação de senha"
                      : "Esqueci minha senha"}
                  </button>
                )}
              </div>

              <div className="ec-auth-input-wrap">
                <input
                  ref={passwordInputRef}
                  id="ec-auth-password"
                  type={
                    isLogin
                      ? showLoginPassword
                        ? "text"
                        : "password"
                      : showSignupPassword
                      ? "text"
                      : "password"
                  }
                  className="ec-auth-input has-toggle"
                  placeholder="Senha"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onFocus={!isLogin ? handlePasswordFocus : undefined}
                  onBlur={!isLogin ? handlePasswordBlur : undefined}
                  minLength={isLogin ? 6 : 8}
                  required
                />

                <button
                  type="button"
                  className="ec-auth-eye-btn"
                  aria-label="Mostrar ou ocultar senha"
                  onMouseDown={(e) => {
                    if (!isLogin) {
                      e.preventDefault();
                      handlePasswordFocus();
                    }
                  }}
                  onClick={() => {
                    if (isLogin) {
                      setShowLoginPassword((prev) => !prev);
                    } else {
                      setShowSignupPassword((prev) => !prev);
                      handlePasswordFocus();
                      passwordInputRef.current?.focus();
                    }
                  }}
                >
                  {(isLogin ? showLoginPassword : showSignupPassword)
                    ? "Ocultar"
                    : "Ver"}
                </button>
              </div>

              {!isLogin && (
                <div
                  className={`ec-password-rules-collapse ${
                    passwordFocused ? "is-open" : ""
                  }`}
                >
                  <ul
                    className="password-requirements"
                    aria-live="polite"
                  >
                    <li className={passwordChecks.minLength ? "is-ok" : ""}>
                      <span className="ec-rule-dot" aria-hidden="true">
                        {passwordChecks.minLength ? "✓" : "•"}
                      </span>
                      <span>Pelo menos 8 caracteres</span>
                    </li>
                    <li className={passwordChecks.hasUpper ? "is-ok" : ""}>
                      <span className="ec-rule-dot" aria-hidden="true">
                        {passwordChecks.hasUpper ? "✓" : "•"}
                      </span>
                      <span>Uma letra maiúscula (A-Z)</span>
                    </li>
                    <li className={passwordChecks.hasLower ? "is-ok" : ""}>
                      <span className="ec-rule-dot" aria-hidden="true">
                        {passwordChecks.hasLower ? "✓" : "•"}
                      </span>
                      <span>Uma letra minúscula (a-z)</span>
                    </li>
                    <li className={passwordChecks.hasNumber ? "is-ok" : ""}>
                      <span className="ec-rule-dot" aria-hidden="true">
                        {passwordChecks.hasNumber ? "✓" : "•"}
                      </span>
                      <span>Pelo menos um número (0-9)</span>
                    </li>
                    <li className={passwordChecks.hasSpecial ? "is-ok" : ""}>
                      <span className="ec-rule-dot" aria-hidden="true">
                        {passwordChecks.hasSpecial ? "✓" : "•"}
                      </span>
                      <span>Um caractere especial (!@#$%...)</span>
                    </li>
                  </ul>
                </div>
              )}
            </div>

            <button type="submit" className="ec-auth-submit-btn">
              {isLogin ? "Entrar" : "Cadastrar"}
            </button>
          </form>

          {isLogin && forgotPasswordOpen && (
            <div className="forgot-password-box">
              <p className="ec-recovery-hint">
                Enviaremos um link para redefinir sua senha por e-mail.
              </p>
              <form
                className="forgot-password-form"
                onSubmit={handleSendPasswordReset}
              >
                <input
                  type="email"
                  className="ec-auth-input"
                  placeholder="E-mail para receber o link"
                  value={resetEmail}
                  onChange={(event) => setResetEmail(event.target.value)}
                  required
                />
                <button
                  type="submit"
                  className="ec-recovery-submit-btn"
                  disabled={resetSending}
                >
                  {resetSending
                    ? "Enviando..."
                    : "Enviar e-mail de recuperação"}
                </button>
              </form>
            </div>
          )}

          {message && (
            <p
              className={`auth-message ${
                messageType === "success" ? "is-success" : "is-error"
              }`}
              role="status"
            >
              {message}
            </p>
          )}

          <div className="ec-auth-footer">
            <span>{isLogin ? "Ainda não tem conta?" : "Já tem conta?"}</span>
            <Link
              to={isLogin ? "/cadastro" : "/login"}
              className="ec-auth-switch-link"
              onClick={() => {
                setMessage("");
                setForgotPasswordOpen(false);
                setPasswordFocused(false);
              }}
            >
              {isLogin ? "Cadastre-se" : "Fazer login"}
            </Link>
          </div>
        </section>
      </div>
    </main>
  );

  return (
    <NotifyProvider>
      {!isAdminRoute && (
        <Header
          user={user}
          avatarUrl={avatarUrl}
          onLogout={handleLogout}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          unreadNotificationsCount={unreadNotifs}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />
      )}

      <Routes>
        {/* Telas de autenticação fora do AppLayout */}
        <Route path="/login" element={authScreen} />
        <Route path="/cadastro" element={authScreen} />

        {/* Console administrativo isolado, fora do AppLayout */}
        <Route
          path="/admin"
          element={
            <AdminRoute user={user}>
              <AdminConsole user={user} />
            </AdminRoute>
          }
        />

        {/* Rotas principais com Header + Sidebar recolhível / Drawer mobile */}
        <Route
          element={
            <AppLayout
              user={user}
              mobileMenuOpen={mobileMenuOpen}
              onCloseMobileMenu={() => setMobileMenuOpen(false)}
            />
          }
        >
          <Route path="/" element={<Home user={user} />} />

          <Route path="/explorar" element={<ExploreClubs user={user} />} />

          <Route path="/buscar" element={<SearchResults user={user} />} />

          <Route path="/clube/:clubId" element={<ClubDetails user={user} />} />

          <Route
            path="/clube/:clubId/nova-publicacao"
            element={
              <ProtectedRoute user={user}>
                <CreatePost user={user} />
              </ProtectedRoute>
            }
          />

          <Route
            path="/clube/:clubId/post/:postId"
            element={<PostDetails user={user} />}
          />

          <Route
            path="/clube/:clubId/solicitacoes"
            element={
              <ProtectedRoute user={user}>
                <ManageRequests />
              </ProtectedRoute>
            }
          />

          <Route path="/contato" element={<Contact user={user} />} />

          <Route
            path="/criar-clube"
            element={
              <ProtectedRoute user={user}>
                <CreateClub user={user} />
              </ProtectedRoute>
            }
          />

          <Route
            path="/notificacoes"
            element={
              <ProtectedRoute user={user}>
                <Notifications user={user} />
              </ProtectedRoute>
            }
          />

          <Route
            path="/perfil"
            element={
              <ProtectedRoute user={user}>
                <Profile user={user} onAvatarChange={setAvatarUrl} />
              </ProtectedRoute>
            }
          />

          <Route
            path="/usuario/:userId"
            element={<PublicProfile user={user} />}
          />

          <Route path="/pessoas" element={<People user={user} />} />

          <Route
            path="/clube/:clubId/gerenciar"
            element={
              <ProtectedRoute user={user}>
                <ManageClub user={user} />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </NotifyProvider>
  );
}

export default App;