import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  serverTimestamp
} from "firebase/firestore";
import { db } from "../firebase";

export function formatStamp(dateInput = new Date()) {
  if (!dateInput) return "—";
  const d =
    typeof dateInput.toDate === "function"
      ? dateInput.toDate()
      : dateInput instanceof Date
      ? dateInput
      : new Date(dateInput);

  if (Number.isNaN(d.getTime())) return "—";
  return `${d.toLocaleDateString("pt-BR")} ${d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit"
  })}`;
}

export function normalizeRoleLabel(rawRole) {
  const r = String(rawRole || "").toLowerCase();
  if (r === "admingeral" || r === "admin_geral" || r === "platform_admin") {
    return "Admin Geral";
  }
  if (r === "admin_clube" || r === "club_admin" || r === "admin") {
    return "Admin de clube";
  }
  return "Usuário comum";
}

export async function isPlatformAdmin(uid) {
  if (!uid) return false;
  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (!snap.exists()) return false;
    const role = String(snap.data()?.role || "").toLowerCase();
    return role === "admingeral" || role === "admin_geral";
  } catch (error) {
    console.error("Erro ao verificar permissão de Admin Geral:", error);
    return false;
  }
}

export async function recordAdminAudit({ adminName, action, target, details }) {
  const entry = {
    admin: adminName || "Admin Geral",
    action,
    target,
    details: details || "",
    createdAt: serverTimestamp(),
    date: formatStamp(new Date())
  };

  const ref = await addDoc(collection(db, "adminAuditLogs"), entry);
  return { id: ref.id, ...entry };
}

export async function fetchAdminDashboardOverview() {
  const [
    usersSnap,
    clubsSnap,
    postsSnap,
    commentsSnap,
    postReportsSnap,
    commentReportsSnap,
    globalReportsSnap,
    msgsSnap,
    auditSnap
  ] = await Promise.all([
    getDocs(collection(db, "users")),
    getDocs(collection(db, "clubs")),
    getDocs(collection(db, "posts")),
    getDocs(collection(db, "comments")),
    getDocs(collection(db, "postReports")),
    getDocs(collection(db, "commentReports")),
    getDocs(collection(db, "reports")),
    getDocs(collection(db, "contactMessages")),
    getDocs(
      query(
        collection(db, "adminAuditLogs"),
        orderBy("createdAt", "desc"),
        limit(8)
      )
    )
  ]);

  const now = Date.now();
  const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
  const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

  let users7d = 0;
  let users30d = 0;
  usersSnap.forEach((d) => {
    const created = d.data()?.createdAt?.toDate?.()?.getTime?.();
    if (created) {
      if (created >= sevenDaysAgo) users7d += 1;
      if (created >= thirtyDaysAgo) users30d += 1;
    }
  });

  const categoryCounts = {};
  let recentClubs30d = 0;
  clubsSnap.forEach((d) => {
    const data = d.data() || {};
    const cat = data.category || "Sem categoria";
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    const created = data.createdAt?.toDate?.()?.getTime?.();
    if (created && created >= thirtyDaysAgo) recentClubs30d += 1;
  });

  const totalClubsCount = clubsSnap.size || 1;
  const categories = {};
  Object.entries(categoryCounts).forEach(([cat, count]) => {
    categories[cat] = Math.round((count / totalClubsCount) * 100);
  });

  const isPendingStatus = (st) => {
    const s = String(st || "pending").toLowerCase();
    return s === "pending" || s === "pendente" || s === "pendentes";
  };

  let pendingReports = 0;
  postReportsSnap.forEach((d) => {
    if (isPendingStatus(d.data()?.status)) pendingReports += 1;
  });
  commentReportsSnap.forEach((d) => {
    if (isPendingStatus(d.data()?.status)) pendingReports += 1;
  });
  globalReportsSnap.forEach((d) => {
    if (isPendingStatus(d.data()?.status)) pendingReports += 1;
  });

  let pendingMessages = 0;
  msgsSnap.forEach((d) => {
    if (isPendingStatus(d.data()?.status)) pendingMessages += 1;
  });

  const recentAudit = auditSnap.docs.map((d) => ({
    id: d.id,
    date: d.data()?.date || formatStamp(d.data()?.createdAt),
    ...d.data()
  }));

  return {
    totalUsers: usersSnap.size,
    totalClubs: clubsSnap.size,
    totalPosts: postsSnap.size,
    totalComments: commentsSnap.size,
    users7d,
    users30d,
    recentClubs30d,
    pendingReports,
    pendingMessages,
    categories,
    recentAudit
  };
}

export async function fetchAllUsersAdmin() {
  const [usersSnap, profilesSnap, membersSnap, postsSnap, commentsSnap, clubsSnap] =
    await Promise.all([
      getDocs(collection(db, "users")),
      getDocs(collection(db, "publicProfiles")),
      getDocs(collection(db, "clubMembers")),
      getDocs(collection(db, "posts")),
      getDocs(collection(db, "comments")),
      getDocs(collection(db, "clubs"))
    ]);

  const profileMap = {};
  profilesSnap.forEach((d) => {
    profileMap[d.id] = d.data() || {};
  });

  const clubNameMap = {};
  clubsSnap.forEach((d) => {
    clubNameMap[d.id] = d.data()?.name || d.id;
  });

  const userClubsMap = {};
  const userIsClubAdmin = {};
  membersSnap.forEach((d) => {
    const m = d.data() || {};
    if (!m.userId) return;
    if (!userClubsMap[m.userId]) userClubsMap[m.userId] = [];
    userClubsMap[m.userId].push(clubNameMap[m.clubId] || m.clubId);
    if (m.role === "admin") userIsClubAdmin[m.userId] = true;
  });

  const userPostsCount = {};
  postsSnap.forEach((d) => {
    const authorId = d.data()?.authorId;
    if (authorId) userPostsCount[authorId] = (userPostsCount[authorId] || 0) + 1;
  });

  const userCommentsCount = {};
  commentsSnap.forEach((d) => {
    const authorId = d.data()?.authorId;
    if (authorId) userCommentsCount[authorId] = (userCommentsCount[authorId] || 0) + 1;
  });

  return usersSnap.docs.map((d) => {
    const data = d.data() || {};
    const profile = profileMap[d.id] || {};
    const joinedDate = data.createdAt?.toDate?.() || null;

    let effectiveRole = data.role || "";
    if (!effectiveRole && userIsClubAdmin[d.id]) {
      effectiveRole = "admin_clube";
    }

    const displayName = data.name || profile.name || "Utilizador";
    const handle = profile.username
      ? `@${profile.username}`
      : data.handle || displayName;

    return {
      id: d.id,
      name: displayName,
      handle,
      email: data.email || "—",
      role: effectiveRole || "usuario",
      joined: joinedDate ? joinedDate.toLocaleDateString("pt-BR") : "—",
      posts: userPostsCount[d.id] || 0,
      comments: userCommentsCount[d.id] || 0,
      clubs: userClubsMap[d.id] || []
    };
  });
}

export async function setUserPlatformRole(
  uid,
  newRole,
  adminName,
  targetName,
  notify
) {
  try {
    await updateDoc(doc(db, "users", uid), { role: newRole });
    await recordAdminAudit({
      adminName,
      action:
        newRole === "admingeral"
          ? "Promoveu a Administrador da plataforma"
          : "Removeu cargo de Administrador da plataforma",
      target: targetName || uid,
      details: `Cargo atualizado para ${newRole}.`
    });
    notify?.success?.(
      newRole === "admingeral"
        ? `${targetName || "Usuário"} promovido a Admin Geral.`
        : `Cargo de Admin Geral removido de ${targetName || "usuário"}.`
    );
  } catch (error) {
    notify?.error?.(
      error?.message || "Não foi possível atualizar o cargo do usuário."
    );
    throw error;
  }
}

export async function deleteUserAccountAdmin(uid, adminName, targetName, notify) {
  try {
    await deleteDoc(doc(db, "users", uid));
    await recordAdminAudit({
      adminName,
      action: "Excluiu conta de usuário",
      target: targetName || uid,
      details: "Documento removido da coleção users."
    });
    notify?.success?.(`Conta de ${targetName || "usuário"} excluída.`);
  } catch (error) {
    notify?.error?.(
      error?.message || "Não foi possível excluir a conta do usuário."
    );
    throw error;
  }
}

export async function fetchAllClubsAdmin() {
  const [clubsSnap, membersSnap, postsSnap, commentsSnap, postReportsSnap, commentReportsSnap] =
    await Promise.all([
      getDocs(collection(db, "clubs")),
      getDocs(collection(db, "clubMembers")),
      getDocs(collection(db, "posts")),
      getDocs(collection(db, "comments")),
      getDocs(collection(db, "postReports")),
      getDocs(collection(db, "commentReports"))
    ]);

  const membersByClub = {};
  const adminsByClub = {};
  membersSnap.forEach((d) => {
    const m = d.data() || {};
    if (!m.clubId) return;
    membersByClub[m.clubId] = (membersByClub[m.clubId] || 0) + 1;
    if (m.role === "admin") {
      if (!adminsByClub[m.clubId]) adminsByClub[m.clubId] = [];
      adminsByClub[m.clubId].push(m.userName || m.userId);
    }
  });

  const postsByClub = {};
  postsSnap.forEach((d) => {
    const cid = d.data()?.clubId;
    if (cid) postsByClub[cid] = (postsByClub[cid] || 0) + 1;
  });

  const commentsByClub = {};
  commentsSnap.forEach((d) => {
    const cid = d.data()?.clubId;
    if (cid) commentsByClub[cid] = (commentsByClub[cid] || 0) + 1;
  });

  const alertsByClub = {};
  const countAlert = (snap) => {
    snap.forEach((d) => {
      const r = d.data() || {};
      const st = String(r.status || "pending").toLowerCase();
      if (r.clubId && (st === "pending" || st === "pendente" || st === "pendentes")) {
        alertsByClub[r.clubId] = (alertsByClub[r.clubId] || 0) + 1;
      }
    });
  };
  countAlert(postReportsSnap);
  countAlert(commentReportsSnap);

  return clubsSnap.docs.map((d) => {
    const data = d.data() || {};
    const alerts = alertsByClub[d.id] || 0;
    const isArchived = data.status === "archived" || data.archived === true;
    return {
      id: d.id,
      name: data.name || "Clube sem nome",
      category: data.category || "Geral",
      visibility:
        data.visibility === "private" || data.isPrivate ? "Privado" : "Público",
      status: isArchived
        ? "Arquivado"
        : alerts > 0
        ? "Denunciado"
        : "Ativo",
      creator: data.creatorName || data.creatorId || "—",
      admins: adminsByClub[d.id] || [],
      membersCount: membersByClub[d.id] || 0,
      postsCount: postsByClub[d.id] || 0,
      commentsCount: commentsByClub[d.id] || 0,
      alerts
    };
  });
}

export async function setClubStatusAdmin(
  clubId,
  nextStatus,
  adminName,
  clubName,
  notify
) {
  try {
    const firestoreStatus = nextStatus === "Arquivado" ? "archived" : "active";
    await updateDoc(doc(db, "clubs", clubId), {
      status: firestoreStatus
    });
    await recordAdminAudit({
      adminName,
      action: nextStatus === "Arquivado" ? "Arquivou clube" : "Reativou clube",
      target: clubName || clubId,
      details: `Situação definida como ${nextStatus}.`
    });
    notify?.success?.(
      nextStatus === "Arquivado"
        ? `Clube "${clubName || clubId}" arquivado.`
        : `Clube "${clubName || clubId}" reativado.`
    );
  } catch (error) {
    notify?.error?.(
      error?.message || "Não foi possível alterar a situação do clube."
    );
    throw error;
  }
}

export async function deleteClubAdmin(clubId, adminName, clubName, notify) {
  try {
    await deleteDoc(doc(db, "clubs", clubId));
    await recordAdminAudit({
      adminName,
      action: "Excluiu clube da plataforma",
      target: clubName || clubId,
      details: "Exclusão executada pelo Administrador Geral."
    });
    notify?.success?.(`Clube "${clubName || clubId}" excluído.`);
  } catch (error) {
    notify?.error?.(error?.message || "Não foi possível excluir o clube.");
    throw error;
  }
}

function normalizeReportStatus(st) {
  const s = String(st || "pending").toLowerCase();
  if (s === "resolved" || s === "resolvida" || s === "resolvidas") return "Resolvidas";
  if (s === "reviewing" || s === "em análise") return "Em análise";
  return "Pendentes";
}

export async function fetchReportsAdmin() {
  const [postReportsSnap, commentReportsSnap, globalReportsSnap, clubsSnap] =
    await Promise.all([
      getDocs(collection(db, "postReports")),
      getDocs(collection(db, "commentReports")),
      getDocs(collection(db, "reports")),
      getDocs(collection(db, "clubs"))
    ]);

  const clubNameMap = {};
  clubsSnap.forEach((d) => {
    clubNameMap[d.id] = d.data()?.name || d.id;
  });

  const list = [];

  postReportsSnap.forEach((d) => {
    const r = d.data() || {};
    list.push({
      id: d.id,
      sourceCollection: "postReports",
      targetType: "Publicação",
      targetId: r.postId || "",
      targetTitle: r.postTitle || `Publicação (${r.postId || d.id})`,
      targetAuthor: r.authorName || r.authorId || "—",
      clubName: clubNameMap[r.clubId] || r.clubId || "—",
      reporter: r.reporterName || r.reportedBy || "—",
      reason: r.reason || "Não especificado",
      description: r.details || r.description || "",
      snippet: r.snippet || "",
      date: r.date || formatStamp(r.createdAt),
      status: normalizeReportStatus(r.status),
      verdict: r.verdict || ""
    });
  });

  commentReportsSnap.forEach((d) => {
    const r = d.data() || {};
    list.push({
      id: d.id,
      sourceCollection: "commentReports",
      targetType: "Comentário",
      targetId: r.commentId || "",
      targetTitle: r.commentTitle || `Comentário (${r.commentId || d.id})`,
      targetAuthor: r.authorName || r.authorId || "—",
      clubName: clubNameMap[r.clubId] || r.clubId || "—",
      reporter: r.reporterName || r.reportedBy || "—",
      reason: r.reason || "Não especificado",
      description: r.details || r.description || "",
      snippet: r.snippet || "",
      date: r.date || formatStamp(r.createdAt),
      status: normalizeReportStatus(r.status),
      verdict: r.verdict || ""
    });
  });

  globalReportsSnap.forEach((d) => {
    const r = d.data() || {};
    list.push({
      id: d.id,
      sourceCollection: "reports",
      targetType: r.targetType || "Denúncia",
      targetId: r.targetId || "",
      targetTitle: r.targetTitle || "Item denunciado",
      targetAuthor: r.targetAuthor || "—",
      clubName: r.clubName || "Plataforma",
      reporter: r.reporter || r.reportedBy || "—",
      reason: r.reason || "Não especificado",
      description: r.description || "",
      snippet: r.snippet || "",
      date: r.date || formatStamp(r.createdAt),
      status: normalizeReportStatus(r.status),
      verdict: r.verdict || ""
    });
  });

  return list;
}

export async function resolveReportAdmin({
  report,
  actionLabel,
  verdict,
  adminName,
  removeTargetContent = false,
  notify
}) {
  try {
    if (removeTargetContent && report.targetId) {
      if (report.targetType === "Publicação") {
        await deleteDoc(doc(db, "posts", report.targetId));
      } else if (report.targetType === "Comentário") {
        await deleteDoc(doc(db, "comments", report.targetId));
      }
    }

    const colName = report.sourceCollection || "reports";
    await updateDoc(doc(db, colName, report.id), {
      status: "resolved",
      verdict,
      resolvedAt: serverTimestamp()
    });

    await recordAdminAudit({
      adminName,
      action: actionLabel,
      target: report.targetTitle,
      details: verdict
    });

    notify?.success?.("Denúncia resolvida com sucesso.");
  } catch (error) {
    notify?.error?.(error?.message || "Não foi possível resolver a denúncia.");
    throw error;
  }
}

export async function fetchContactMessagesAdmin() {
  const snap = await getDocs(collection(db, "contactMessages"));
  return snap.docs.map((d) => {
    const data = d.data() || {};
    return {
      id: d.id,
      userId: data.userId || null,
      userName: data.userName || "Membro",
      handle: data.handle || data.userName || "Membro",
      topic: data.topic || "Contato",
      status: data.status || "Pendentes",
      updatedAt: data.updatedAt || formatStamp(data.createdAt),
      thread: Array.isArray(data.thread) ? data.thread : []
    };
  });
}

export async function replyContactMessageAdmin({
  message,
  replyText,
  adminName,
  nextStatus = "Respondidas",
  notify
}) {
  try {
    const updatedThread = [
      ...(message.thread || []),
      {
        sender: "admin",
        author: adminName,
        time: formatStamp(new Date()),
        text: replyText
      }
    ];

    await updateDoc(doc(db, "contactMessages", message.id), {
      thread: updatedThread,
      status: nextStatus,
      updatedAt: formatStamp(new Date())
    });

    await recordAdminAudit({
      adminName,
      action: "Respondeu mensagem de contato",
      target: message.userName || message.handle,
      details: replyText
    });

    notify?.success?.("Resposta enviada ao usuário.");
    return updatedThread;
  } catch (error) {
    notify?.error?.(error?.message || "Não foi possível enviar a resposta.");
    throw error;
  }
}

export async function sendAdminNotification({
  title,
  target,
  targetUserId = null,
  targetUserName = null,
  targetType = "all_users",
  body,
  adminName,
  notify
}) {
  try {
    const cleanTitle = String(title || "").trim();
    const cleanBody = String(body || "").trim();
    const senderLabel = adminName || "Administração EntreClubes";

    const finalTitle =
      cleanTitle ||
      (targetUserName
        ? `Aviso da administração para ${targetUserName}`
        : "Comunicado da administração");

    const payload = {
      title: finalTitle,
      target: targetUserName ? `Usuário: ${targetUserName}` : target,
      targetType,
      targetUserId,
      targetUserName: targetUserName || null,
      body: cleanBody,
      sentBy: senderLabel,
      date: formatStamp(new Date()),
      createdAt: serverTimestamp()
    };

    const ref = await addDoc(collection(db, "adminNotifications"), payload);

    if (targetUserId) {
      await addDoc(collection(db, "notifications"), {
        recipientId: targetUserId,
        recipientName: targetUserName || null,
        senderName: senderLabel,
        type: "admin_direct",
        title: finalTitle,
        message: cleanBody,
        isRead: false,
        createdAt: serverTimestamp()
      });
    } else if (targetType === "all_users" || targetType === "club_admins") {
      const [usersSnap, membersSnap] = await Promise.all([
        getDocs(collection(db, "users")),
        getDocs(collection(db, "clubMembers"))
      ]);

      const clubAdminIds = new Set();
      membersSnap.forEach((d) => {
        const m = d.data() || {};
        if (m.role === "admin" && m.userId) {
          clubAdminIds.add(m.userId);
        }
      });

      const recipientIds = [];
      usersSnap.forEach((d) => {
        if (targetType === "all_users") {
          recipientIds.push(d.id);
        } else if (targetType === "club_admins" && clubAdminIds.has(d.id)) {
          recipientIds.push(d.id);
        }
      });

      await Promise.all(
        recipientIds.map((uid) =>
          addDoc(collection(db, "notifications"), {
            recipientId: uid,
            senderName: senderLabel,
            type: "admin_broadcast",
            title: finalTitle,
            message: cleanBody,
            isRead: false,
            createdAt: serverTimestamp()
          })
        )
      );
    }

    await recordAdminAudit({
      adminName: senderLabel,
      action: "Enviou comunicado administrativo",
      target: targetUserName || target,
      details: `${finalTitle} — ${cleanBody}`
    });

    notify?.success?.("Comunicado administrativo enviado.");
    return { id: ref.id, ...payload };
  } catch (error) {
    notify?.error?.(
      error?.message || "Não foi possível enviar o comunicado administrativo."
    );
    throw error;
  }
}

export async function fetchAdminNotifications() {
  const snap = await getDocs(
    query(
      collection(db, "adminNotifications"),
      orderBy("createdAt", "desc"),
      limit(40)
    )
  );
  return snap.docs.map((d) => ({
    id: d.id,
    date: d.data()?.date || formatStamp(d.data()?.createdAt),
    ...d.data()
  }));
}

export async function fetchAuditLogsAdmin() {
  const snap = await getDocs(
    query(
      collection(db, "adminAuditLogs"),
      orderBy("createdAt", "desc"),
      limit(80)
    )
  );
  return snap.docs.map((d) => ({
    id: d.id,
    date: d.data()?.date || formatStamp(d.data()?.createdAt),
    ...d.data()
  }));
}