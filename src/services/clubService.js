import {
  collection,
  addDoc,
  setDoc,
  getDocs,
  getDoc,
  doc,
  query,
  where,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp
} from "firebase/firestore";

import { db, auth } from "../firebase";
import { getPublicProfile } from "./userService";
import { createNotification } from "./notificationService";

function getProfileName(profile, fallback = "Usuário") {
  if (profile?.username) {
    return `@${profile.username.replace(/^@/, "")}`;
  }

  return profile?.name || fallback;
}

async function getUserPublicName(userId, fallback = "Usuário") {
  if (!userId) return fallback;

  try {
    const profile = await getPublicProfile(userId);
    return getProfileName(profile, fallback);
  } catch (error) {
    console.error("Erro ao buscar perfil público:", error);
    return fallback;
  }
}

// Todos os membros terão o ID: clubId_userId.
function getMembershipRef(clubId, userId) {
  return doc(db, "clubMembers", `${clubId}_${userId}`);
}

// Cada clube possui uma área Geral independente.
export function getGeneralAreaId(clubId) {
  return `${clubId}_general`;
}

// Cada ciclo também possui sua própria área.
export function getCycleAreaId(clubId, cycleId) {
  return `${clubId}_cycle_${cycleId}`;
}

async function ensureGeneralArea(clubId) {
  const areaId = getGeneralAreaId(clubId);
  const areaRef = doc(db, "clubAreas", areaId);
  const areaSnapshot = await getDoc(areaRef);

  if (!areaSnapshot.exists()) {
    await setDoc(areaRef, {
      clubId,
      areaType: "general",
      cycleId: null,
      pinnedPostId: null,
      createdAt: serverTimestamp()
    });
  }

  return areaId;
}

// Garante que o criador também esteja registrado como administrador.
async function ensureCreatorMembership(clubId, clubData) {
  const currentUser = auth.currentUser;

  if (!currentUser || currentUser.uid !== clubData.creatorId) {
    return false;
  }

  try {
    const membershipRef = getMembershipRef(clubId, currentUser.uid);
    const existing = await getDoc(membershipRef);

    if (existing.exists()) {
      return false;
    }

    const name = await getUserPublicName(
      currentUser.uid,
      currentUser.displayName || "Criador"
    );

    await setDoc(membershipRef, {
      clubId,
      userId: currentUser.uid,
      name,
      role: "admin",
      joinedAt: clubData.createdAt || serverTimestamp()
    });

    return true;
  } catch (error) {
    console.error("Não foi possível corrigir o registro do criador:", error);
    return false;
  }
}

async function isClubAdmin(clubId, clubData, userId) {
  if (!userId || !clubData) return false;

  if (clubData.creatorId === userId) {
    return true;
  }

  const membership = await getClubMembership(clubId, userId);
  return membership?.role === "admin";
}

function normalizeImageUrl(rawUrl) {
  const trimmed = String(rawUrl || "").trim();

  if (!trimmed) {
    return "";
  }

  try {
    const parsed = new URL(trimmed);

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("A URL da imagem deve começar com http:// ou https://.");
    }

    return parsed.toString();
  } catch (error) {
    if (error.message?.includes("http://")) {
      throw error;
    }

    throw new Error("Informe um link válido para a imagem (http:// ou https://).");
  }
}

// Criar clube e cadastrar o criador como administrador.
export async function createClub(clubData, user) {
  const creatorName = await getUserPublicName(
    user.uid,
    user.displayName || "Criador"
  );

  const clubRef = await addDoc(collection(db, "clubs"), {
    name: clubData.name,
    description: clubData.description,
    category: clubData.category,
    visibility: clubData.visibility,
    format: clubData.format,
    creatorId: user.uid,
    creatorName,
    photoURL: clubData.photoURL || null,
    status: "active",
    createdAt: serverTimestamp()
  });

  await setDoc(getMembershipRef(clubRef.id, user.uid), {
    clubId: clubRef.id,
    userId: user.uid,
    name: creatorName,
    role: "admin",
    joinedAt: serverTimestamp()
  });

  await ensureGeneralArea(clubRef.id);

  return clubRef.id;
}

// Trocar ou remover (null) a foto do clube. As regras exigem ser administrador.
export async function updateClubPhoto(clubId, photoURL) {
  await updateDoc(doc(db, "clubs", clubId), { photoURL });
}

// Buscar participação de um usuário pelo ID padronizado.
export async function getClubMembership(clubId, userId) {
  if (!userId) return null;

  const membershipRef = getMembershipRef(clubId, userId);
  const snapshot = await getDoc(membershipRef);

  if (!snapshot.exists()) return null;

  return {
    id: snapshot.id,
    ...snapshot.data()
  };
}

export async function hasJoinedClub(clubId, userId) {
  const membership = await getClubMembership(clubId, userId);
  return Boolean(membership);
}

// Buscar os membros de um clube (incluindo nome e photoURL atualizados).
export async function getClubMembers(clubId) {
  const membersQuery = query(
    collection(db, "clubMembers"),
    where("clubId", "==", clubId)
  );

  const snapshot = await getDocs(membersQuery);

  return Promise.all(
    snapshot.docs.map(async (document) => {
      const memberData = document.data();

      let profile = null;
      if (memberData.userId) {
        try {
          profile = await getPublicProfile(memberData.userId);
        } catch (error) {
          console.error("Erro ao buscar perfil do membro:", error);
        }
      }

      const name = getProfileName(profile, memberData.name || "Usuário");

      return {
        id: document.id,
        ...memberData,
        name,
        photoURL: profile?.photoURL || null
      };
    })
  );
}

// Buscar clubes.
export async function getClubs(userId = null) {
  const clubsSnapshot = await getDocs(collection(db, "clubs"));

  return Promise.all(
    clubsSnapshot.docs.map(async (document) => {
      const clubData = document.data();
      const clubId = document.id;

      if (userId && clubData.creatorId === userId) {
        await ensureCreatorMembership(clubId, clubData);
      }

      const membership = userId
        ? await getClubMembership(clubId, userId)
        : null;

      const isMember =
        Boolean(membership) ||
        Boolean(userId && clubData.creatorId === userId);

      const canSeeMembers =
        clubData.visibility === "public" || isMember;

      let memberCount = null;

      if (canSeeMembers) {
        const membersQuery = query(
          collection(db, "clubMembers"),
          where("clubId", "==", clubId)
        );

        const membersSnapshot = await getDocs(membersQuery);
        memberCount = membersSnapshot.size;
      }

      const creatorName = await getUserPublicName(
        clubData.creatorId,
        clubData.creatorName || "Criador"
      );

      return {
        id: clubId,
        ...clubData,
        creatorName,
        memberCount,
        isMember,
        myRole:
          membership?.role ||
          (userId && clubData.creatorId === userId ? "admin" : null)
      };
    })
  );
}

// Buscar um clube específico.
export async function getClubById(clubId) {
  const clubRef = doc(db, "clubs", clubId);
  const clubSnapshot = await getDoc(clubRef);

  if (!clubSnapshot.exists()) return null;

  const clubData = clubSnapshot.data();

  if (auth.currentUser && auth.currentUser.uid === clubData.creatorId) {
    try {
      await ensureCreatorMembership(clubId, clubData);
    } catch (error) {
      console.warn("Aviso ao garantir vínculo do criador:", error);
    }
  }

  try {
    await ensureGeneralArea(clubId);
  } catch (error) {
    console.warn("Aviso ao garantir área geral do clube:", error);
  }

  let creatorName = clubData.creatorName || "Criador";
  try {
    creatorName = await getUserPublicName(
      clubData.creatorId,
      clubData.creatorName || "Criador"
    );
  } catch (error) {
    console.warn("Aviso ao buscar nome público do criador:", error);
  }

  return {
    id: clubSnapshot.id,
    ...clubData,
    creatorName
  };
}

// ----------------------------------------
// CICLOS
// ----------------------------------------

function convertToDate(value, isEndOfDay = false) {
  if (!value) return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const copy = new Date(value.getTime());
    if (
      isEndOfDay &&
      copy.getHours() === 0 &&
      copy.getMinutes() === 0 &&
      copy.getSeconds() === 0
    ) {
      copy.setHours(23, 59, 59, 999);
    }
    return copy;
  }

  if (value?.toDate) {
    return value.toDate();
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (dateOnlyMatch) {
      const year = Number(dateOnlyMatch[1]);
      const month = Number(dateOnlyMatch[2]) - 1;
      const day = Number(dateOnlyMatch[3]);

      return isEndOfDay
        ? new Date(year, month, day, 23, 59, 59, 999)
        : new Date(year, month, day, 0, 0, 0, 0);
    }

    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  if (typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  return null;
}

function getCycleStatus(cycle) {
  const now = new Date();
  const start = convertToDate(cycle.startAt, false);
  const end = convertToDate(cycle.endAt, true);

  if (!start || !end) return "scheduled";

  if (now < start) return "scheduled";
  if (now > end) return "finished";

  return "active";
}

function sortCycles(cycles) {
  return [...cycles].sort((a, b) => {
    const statusA = getCycleStatus(a);
    const statusB = getCycleStatus(b);

    if (statusA === "active" && statusB !== "active") return -1;
    if (statusB === "active" && statusA !== "active") return 1;

    const dateA = convertToDate(a.startAt)?.getTime() || 0;
    const dateB = convertToDate(b.startAt)?.getTime() || 0;

    return dateB - dateA;
  });
}

async function validateCycleOperation(
  clubId,
  cycleData,
  ignoreCycleId = null
) {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Você precisa estar conectado.");
  }

  const club = await getClubById(clubId);

  if (!club) {
    throw new Error("Clube não encontrado.");
  }

  if (club.status === "archived") {
    throw new Error("Não é possível gerenciar ciclos de um clube arquivado.");
  }

  if (club.format !== "cycles") {
    throw new Error("Este clube não funciona por ciclos.");
  }

  const admin = await isClubAdmin(clubId, club, user.uid);

  if (!admin) {
    throw new Error("Somente administradores podem gerenciar ciclos.");
  }

  const title = cycleData.title?.trim();

  if (!title) {
    throw new Error("Informe o nome do ciclo.");
  }

  const startDate = convertToDate(cycleData.startAt, false);
  const endDate = convertToDate(cycleData.endAt, true);

  if (!startDate || !endDate) {
    throw new Error("Informe as datas de início e término.");
  }

  if (startDate > endDate) {
    throw new Error("A data de término precisa ser posterior à de início.");
  }

  const coverImageUrl = normalizeImageUrl(cycleData.coverImageUrl);

  const existingCycles = await getClubCycles(clubId);

  const overlappingCycle = existingCycles.find((cycle) => {
    if (ignoreCycleId && cycle.id === ignoreCycleId) {
      return false;
    }

    const existingStart = convertToDate(cycle.startAt, false);
    const existingEnd = convertToDate(cycle.endAt, true);

    if (!existingStart || !existingEnd) return false;

    return startDate <= existingEnd && endDate >= existingStart;
  });

  if (overlappingCycle) {
    throw new Error(
      `Este período se sobrepõe ao ciclo "${overlappingCycle.title}".`
    );
  }

  return {
    user,
    title,
    description: cycleData.description?.trim() || "",
    coverImageUrl,
    startDate,
    endDate
  };
}

// Buscar ciclos de um clube.
export async function getClubCycles(clubId) {
  const cyclesQuery = query(
    collection(db, "cycles"),
    where("clubId", "==", clubId)
  );

  const snapshot = await getDocs(cyclesQuery);

  const cycles = snapshot.docs.map((document) => {
    const data = document.data();

    return {
      id: document.id,
      ...data,
      status: getCycleStatus(data),
      areaId: getCycleAreaId(clubId, document.id)
    };
  });

  return sortCycles(cycles);
}

// Criar um ciclo.
export async function createClubCycle(clubId, cycleData) {
  const { user, title, description, coverImageUrl, startDate, endDate } =
    await validateCycleOperation(clubId, cycleData);

  const cycleRef = await addDoc(collection(db, "cycles"), {
    clubId,
    title,
    description,
    coverImageUrl,
    startAt: Timestamp.fromDate(startDate),
    endAt: Timestamp.fromDate(endDate),
    createdBy: user.uid,
    createdAt: serverTimestamp()
  });

  const areaId = getCycleAreaId(clubId, cycleRef.id);

  await setDoc(doc(db, "clubAreas", areaId), {
    clubId,
    areaType: "cycle",
    cycleId: cycleRef.id,
    pinnedPostId: null,
    createdAt: serverTimestamp()
  });

  return cycleRef.id;
}

// Editar um ciclo existente.
export async function updateClubCycle(clubId, cycleId, cycleData) {
  if (!cycleId) {
    throw new Error("Ciclo inválido.");
  }

  const cycleRef = doc(db, "cycles", cycleId);
  const cycleSnapshot = await getDoc(cycleRef);

  if (!cycleSnapshot.exists() || cycleSnapshot.data().clubId !== clubId) {
    throw new Error("Ciclo não encontrado neste clube.");
  }

  const { user, title, description, coverImageUrl, startDate, endDate } =
    await validateCycleOperation(clubId, cycleData, cycleId);

  await updateDoc(cycleRef, {
    title,
    description,
    coverImageUrl,
    startAt: Timestamp.fromDate(startDate),
    endAt: Timestamp.fromDate(endDate),
    updatedBy: user.uid,
    updatedAt: serverTimestamp()
  });
}

// Excluir um ciclo (somente quando não possui publicações associadas).
export async function deleteClubCycle(clubId, cycleId) {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Você precisa estar conectado.");
  }

  const club = await getClubById(clubId);

  if (!club) {
    throw new Error("Clube não encontrado.");
  }

  if (club.status === "archived") {
    throw new Error("Não é possível gerenciar ciclos de um clube arquivado.");
  }

  const admin = await isClubAdmin(clubId, club, user.uid);

  if (!admin) {
    throw new Error("Somente administradores podem excluir ciclos.");
  }

  const cycleRef = doc(db, "cycles", cycleId);
  const cycleSnapshot = await getDoc(cycleRef);

  if (!cycleSnapshot.exists() || cycleSnapshot.data().clubId !== clubId) {
    throw new Error("Ciclo não encontrado neste clube.");
  }

  const cyclePostsQuery = query(
    collection(db, "posts"),
    where("clubId", "==", clubId),
    where("cycleId", "==", cycleId)
  );

  const cyclePostsSnapshot = await getDocs(cyclePostsQuery);

  if (!cyclePostsSnapshot.empty) {
    const count = cyclePostsSnapshot.size;
    throw new Error(
      `Este ciclo possui ${count} ${
        count === 1 ? "publicação vinculada" : "publicações vinculadas"
      } e não pode ser excluído.`
    );
  }

  const areaRef = doc(db, "clubAreas", getCycleAreaId(clubId, cycleId));
  const areaSnapshot = await getDoc(areaRef);

  if (areaSnapshot.exists()) {
    await deleteDoc(areaRef);
  }

  await deleteDoc(cycleRef);
}

// Buscar uma área específica.
export async function getClubArea(clubId, areaType = "general", cycleId = null) {
  if (areaType === "general") {
    const areaId = await ensureGeneralArea(clubId);
    const snapshot = await getDoc(doc(db, "clubAreas", areaId));

    return {
      id: areaId,
      ...snapshot.data()
    };
  }

  if (areaType !== "cycle" || !cycleId) {
    throw new Error("Área inválida.");
  }

  const cycleSnapshot = await getDoc(doc(db, "cycles", cycleId));

  if (!cycleSnapshot.exists() || cycleSnapshot.data().clubId !== clubId) {
    throw new Error("Ciclo não encontrado neste clube.");
  }

  const areaId = getCycleAreaId(clubId, cycleId);
  const areaRef = doc(db, "clubAreas", areaId);
  const areaSnapshot = await getDoc(areaRef);

  if (!areaSnapshot.exists()) {
    await setDoc(areaRef, {
      clubId,
      areaType: "cycle",
      cycleId,
      pinnedPostId: null,
      createdAt: serverTimestamp()
    });
  }

  const updatedSnapshot = await getDoc(areaRef);

  return {
    id: areaId,
    ...updatedSnapshot.data()
  };
}

// Entrar diretamente em clube público.
export async function joinPublicClub(clubId, user) {
  const club = await getClubById(clubId);

  if (!club) {
    throw new Error("Clube não encontrado.");
  }

  if (club.visibility !== "public" || club.status !== "active") {
    throw new Error("Este clube não está disponível para entrada direta.");
  }

  if (club.creatorId === user.uid) {
    throw new Error("Você já é o criador deste clube.");
  }

  if (await hasJoinedClub(clubId, user.uid)) {
    throw new Error("Você já é membro deste clube.");
  }

  const name = await getUserPublicName(
    user.uid,
    user.displayName || "Usuário"
  );

  await setDoc(getMembershipRef(clubId, user.uid), {
    clubId,
    userId: user.uid,
    name,
    role: "member",
    joinedAt: serverTimestamp()
  });
}

// Sair de um clube (se for o criador, transfere para o membro mais antigo).
export async function leaveClub(clubId, user) {
  const club = await getClubById(clubId);

  if (!club) {
    throw new Error("Clube não encontrado.");
  }

  if (club.creatorId === user.uid) {
    await transferCreatorToOldestMember(clubId, user.uid);
    return;
  }

  const membership = await getClubMembership(clubId, user.uid);

  if (!membership) {
    throw new Error("Você não é membro deste clube.");
  }

  await deleteDoc(getMembershipRef(clubId, user.uid));
}

// Solicitar entrada em clube privado.
export async function requestToJoinClub(clubId, user) {
  const club = await getClubById(clubId);

  if (!club) {
    throw new Error("Clube não encontrado.");
  }

  if (club.status === "archived") {
    throw new Error("Não é possível solicitar entrada em um clube arquivado.");
  }

  if (club.creatorId === user.uid) {
    throw new Error("Você já é o criador deste clube.");
  }

  if (club.visibility !== "private") {
    throw new Error("Este clube não precisa de solicitação de entrada.");
  }

  if (await hasJoinedClub(clubId, user.uid)) {
    throw new Error("Você já é membro deste clube.");
  }

  const existingQuery = query(
    collection(db, "joinRequests"),
    where("clubId", "==", clubId),
    where("userId", "==", user.uid),
    where("status", "==", "pending")
  );

  const existingRequests = await getDocs(existingQuery);

  if (!existingRequests.empty) {
    throw new Error("Você já possui uma solicitação pendente.");
  }

  const userName = await getUserPublicName(
    user.uid,
    user.displayName || "Usuário"
  );

  await addDoc(collection(db, "joinRequests"), {
    clubId,
    userId: user.uid,
    userName,
    status: "pending",
    createdAt: serverTimestamp()
  });
}

// Buscar solicitações pendentes de um clube.
export async function getClubJoinRequests(clubId) {
  const requestsQuery = query(
    collection(db, "joinRequests"),
    where("clubId", "==", clubId),
    where("status", "==", "pending")
  );

  const querySnapshot = await getDocs(requestsQuery);

  return Promise.all(
    querySnapshot.docs.map(async (document) => {
      const requestData = document.data();

      const userName = await getUserPublicName(
        requestData.userId,
        requestData.userName || "Usuário"
      );

      return {
        id: document.id,
        ...requestData,
        userName
      };
    })
  );
}

// Aprovar solicitação.
export async function approveJoinRequest(requestId) {
  const requestRef = doc(db, "joinRequests", requestId);
  const requestSnapshot = await getDoc(requestRef);

  if (!requestSnapshot.exists()) {
    throw new Error("Solicitação não encontrada.");
  }

  const requestData = requestSnapshot.data();

  if (requestData.status !== "pending") {
    throw new Error("Esta solicitação já foi respondida.");
  }

  if (!(await hasJoinedClub(requestData.clubId, requestData.userId))) {
    const name = await getUserPublicName(
      requestData.userId,
      requestData.userName || "Usuário"
    );

    await setDoc(
      getMembershipRef(requestData.clubId, requestData.userId),
      {
        clubId: requestData.clubId,
        userId: requestData.userId,
        name,
        role: "member",
        joinedAt: serverTimestamp()
      }
    );
  }

  await updateDoc(requestRef, {
    status: "approved"
  });
}

// Rejeitar solicitação.
export async function rejectJoinRequest(requestId) {
  const requestRef = doc(db, "joinRequests", requestId);
  const requestSnapshot = await getDoc(requestRef);

  if (!requestSnapshot.exists()) {
    throw new Error("Solicitação não encontrada.");
  }

  if (requestSnapshot.data().status !== "pending") {
    throw new Error("Esta solicitação já foi respondida.");
  }

  await updateDoc(requestRef, {
    status: "rejected"
  });
}

// Verificar se existe solicitação pendente.
export async function hasPendingJoinRequest(clubId, userId) {
  const pendingQuery = query(
    collection(db, "joinRequests"),
    where("clubId", "==", clubId),
    where("userId", "==", userId),
    where("status", "==", "pending")
  );

  const snapshot = await getDocs(pendingQuery);

  return !snapshot.empty;
}

// Buscar os clubes dos quais um usuário participa.
export async function getUserClubs(userId) {
  if (!userId) return [];

  const membershipsQuery = query(
    collection(db, "clubMembers"),
    where("userId", "==", userId)
  );

  const createdQuery = query(
    collection(db, "clubs"),
    where("creatorId", "==", userId)
  );

  const [membershipsSnapshot, createdSnapshot] = await Promise.all([
    getDocs(membershipsQuery),
    getDocs(createdQuery)
  ]);

  const roles = new Map();
  const clubs = new Map();

  membershipsSnapshot.docs.forEach((document) => {
    const membership = document.data();
    roles.set(membership.clubId, membership.role);
  });

  createdSnapshot.docs.forEach((document) => {
    clubs.set(document.id, { id: document.id, ...document.data() });
    roles.set(document.id, "admin");
  });

  const missingClubIds = [...roles.keys()].filter(
    (clubId) => !clubs.has(clubId)
  );

  const loadedClubs = await Promise.all(
    missingClubIds.map(async (clubId) => {
      try {
        const snapshot = await getDoc(doc(db, "clubs", clubId));

        if (!snapshot.exists()) return null;

        return { id: snapshot.id, ...snapshot.data() };
      } catch (error) {
        console.error("Não foi possível carregar o clube:", clubId, error);
        return null;
      }
    })
  );

  loadedClubs.filter(Boolean).forEach((club) => clubs.set(club.id, club));

  return [...clubs.values()]
    .map((club) => ({ ...club, myRole: roles.get(club.id) || "member" }))
    .sort((a, b) => (a.name || "").localeCompare(b.name || "", "pt-BR"));
}

// Atualizar informações do clube (nome, descrição, categoria, visibilidade, status).
export async function updateClubDetails(clubId, updates = {}) {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("Você precisa estar conectado.");
  }

  const clubRef = doc(db, "clubs", clubId);
  const clubSnap = await getDoc(clubRef);
  if (!clubSnap.exists()) {
    throw new Error("Clube não encontrado.");
  }

  const clubData = clubSnap.data();
  const admin = await isClubAdmin(clubId, clubData, currentUser.uid);
  if (!admin) {
    throw new Error("Somente administradores podem editar o clube.");
  }

  const payload = { updatedAt: serverTimestamp() };

  if (typeof updates.name === "string") {
    const trimmed = updates.name.trim();
    if (!trimmed) throw new Error("O nome do clube não pode ficar vazio.");
    payload.name = trimmed;
  }

  if (typeof updates.description === "string") {
    payload.description = updates.description.trim();
  }

  if (typeof updates.category === "string" && updates.category.trim()) {
    payload.category = updates.category.trim();
  }

  if (updates.visibility === "public" || updates.visibility === "private") {
    payload.visibility = updates.visibility;
  }

  if (updates.status === "active" || updates.status === "archived") {
    payload.status = updates.status;
  }

  await updateDoc(clubRef, payload);
}

// Excluir clube permanentemente e limpar dados vinculados.
export async function deleteClub(clubId) {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("Você precisa estar conectado.");
  }

  const clubRef = doc(db, "clubs", clubId);
  const clubSnap = await getDoc(clubRef);
  if (!clubSnap.exists()) {
    throw new Error("Clube não encontrado.");
  }

  const clubData = clubSnap.data();
  const admin = await isClubAdmin(clubId, clubData, currentUser.uid);
  if (!admin) {
    throw new Error("Somente administradores podem excluir o clube.");
  }

  const [
    postsSnap,
    commentsSnap,
    likesSnap,
    cyclesSnap,
    areasSnap,
    membersSnap,
    requestsSnap,
    invitesSnap,
    postReportsSnap,
    commentReportsSnap
  ] = await Promise.all([
    getDocs(query(collection(db, "posts"), where("clubId", "==", clubId))),
    getDocs(query(collection(db, "comments"), where("clubId", "==", clubId))),
    getDocs(query(collection(db, "postLikes"), where("clubId", "==", clubId))),
    getDocs(query(collection(db, "cycles"), where("clubId", "==", clubId))),
    getDocs(query(collection(db, "clubAreas"), where("clubId", "==", clubId))),
    getDocs(query(collection(db, "clubMembers"), where("clubId", "==", clubId))),
    getDocs(query(collection(db, "joinRequests"), where("clubId", "==", clubId))),
    getDocs(query(collection(db, "clubInvites"), where("clubId", "==", clubId))),
    getDocs(query(collection(db, "postReports"), where("clubId", "==", clubId))),
    getDocs(query(collection(db, "commentReports"), where("clubId", "==", clubId)))
  ]);

  const docsToDelete = [
    ...commentsSnap.docs,
    ...likesSnap.docs,
    ...postsSnap.docs,
    ...cyclesSnap.docs,
    ...areasSnap.docs,
    ...membersSnap.docs,
    ...requestsSnap.docs,
    ...invitesSnap.docs,
    ...postReportsSnap.docs,
    ...commentReportsSnap.docs
  ];

  await Promise.all(docsToDelete.map((d) => deleteDoc(d.ref)));
  await deleteDoc(clubRef);
}

// Promover ou rebaixar membro entre "admin" e "member".
export async function updateClubMemberRole(clubId, targetUserId, nextRole) {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("Você precisa estar conectado.");
  }

  if (nextRole !== "admin" && nextRole !== "member") {
    throw new Error("Papel inválido.");
  }

  const clubRef = doc(db, "clubs", clubId);
  const clubSnap = await getDoc(clubRef);
  if (!clubSnap.exists()) {
    throw new Error("Clube não encontrado.");
  }

  const clubData = clubSnap.data();
  const admin = await isClubAdmin(clubId, clubData, currentUser.uid);
  if (!admin) {
    throw new Error("Somente administradores podem alterar cargos.");
  }

  if (targetUserId === clubData.creatorId && nextRole !== "admin") {
    throw new Error("O criador original do clube não pode perder o cargo de admin.");
  }

  await updateDoc(getMembershipRef(clubId, targetUserId), {
    role: nextRole
  });
}

// Expulsar membro do clube.
export async function removeClubMember(clubId, targetUserId) {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("Você precisa estar conectado.");
  }

  const clubRef = doc(db, "clubs", clubId);
  const clubSnap = await getDoc(clubRef);
  if (!clubSnap.exists()) {
    throw new Error("Clube não encontrado.");
  }

  const clubData = clubSnap.data();
  const admin = await isClubAdmin(clubId, clubData, currentUser.uid);
  if (!admin) {
    throw new Error("Somente administradores podem expulsar membros.");
  }

  if (targetUserId === clubData.creatorId) {
    throw new Error("Não é possível expulsar o criador do clube.");
  }

  await deleteDoc(getMembershipRef(clubId, targetUserId));
}

// Transfere a liderança/admin para o membro mais antigo quando o criador sai ou tem conta removida.
export async function transferCreatorToOldestMember(clubId, departingUserId) {
  const clubRef = doc(db, "clubs", clubId);
  const clubSnap = await getDoc(clubRef);
  if (!clubSnap.exists()) return null;

  const membersSnap = await getDocs(
    query(collection(db, "clubMembers"), where("clubId", "==", clubId))
  );

  const remaining = membersSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((m) => m.userId !== departingUserId)
    .sort((a, b) => {
      const timeA = a.joinedAt?.toMillis ? a.joinedAt.toMillis() : Number.MAX_SAFE_INTEGER;
      const timeB = b.joinedAt?.toMillis ? b.joinedAt.toMillis() : Number.MAX_SAFE_INTEGER;
      if (timeA !== timeB) return timeA - timeB;
      return String(a.userId).localeCompare(String(b.userId));
    });

  await deleteDoc(getMembershipRef(clubId, departingUserId)).catch(() => {});

  if (remaining.length === 0) {
    await updateDoc(clubRef, {
      status: "archived",
      updatedAt: serverTimestamp()
    });
    return null;
  }

  const successor = remaining[0];
  await updateDoc(getMembershipRef(clubId, successor.userId), {
    role: "admin"
  });

  const successorName = await getUserPublicName(
    successor.userId,
    successor.name || "Administrador"
  );

  await updateDoc(clubRef, {
    creatorId: successor.userId,
    creatorName: successorName,
    updatedAt: serverTimestamp()
  });

  return successor.userId;
}

// Enviar convite para um usuário que ainda não está no clube e criar notificação.
export async function sendClubInvite(clubId, invitedUserId) {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("Você precisa estar conectado.");
  }

  const clubSnap = await getDoc(doc(db, "clubs", clubId));
  if (!clubSnap.exists()) {
    throw new Error("Clube não encontrado.");
  }

  const clubData = clubSnap.data();
  const admin = await isClubAdmin(clubId, clubData, currentUser.uid);
  if (!admin) {
    throw new Error("Somente administradores podem enviar convites.");
  }

  if (await hasJoinedClub(clubId, invitedUserId)) {
    throw new Error("Este usuário já faz parte do clube.");
  }

  const existingSnap = await getDocs(
    query(
      collection(db, "clubInvites"),
      where("clubId", "==", clubId),
      where("invitedUserId", "==", invitedUserId),
      where("status", "==", "pending")
    )
  );

  if (!existingSnap.empty) {
    throw new Error("Já existe um convite pendente para este usuário.");
  }

  const [invitedProfile, senderName] = await Promise.all([
    getPublicProfile(invitedUserId),
    getUserPublicName(
      currentUser.uid,
      currentUser.displayName || "Administrador"
    )
  ]);

  const inviteRef = await addDoc(collection(db, "clubInvites"), {
    clubId,
    clubName: clubData?.name || "Clube",
    invitedUserId,
    invitedName: getProfileName(invitedProfile, "Usuário"),
    invitedBy: currentUser.uid,
    status: "pending",
    createdAt: serverTimestamp()
  });

  const clubName = clubData?.name || "Clube";
  const isPrivate = clubData?.visibility === "private";

  await createNotification({
    recipientId: invitedUserId,
    actorId: currentUser.uid,
    actorName: senderName,
    category: "invite",
    title: `Convite para o clube "${clubName}"`,
    message: `${senderName} convidou você para participar do clube ${clubName} (${
      isPrivate ? "clube privado" : "clube público"
    }).`,
    clubId,
    clubName,
    inviteId: inviteRef.id,
    link: `/clube/${clubId}`
  });
}

// Listar denúncias de posts e comentários do clube.
export async function getClubReports(clubId) {
  const [postReportsSnap, commentReportsSnap] = await Promise.all([
    getDocs(query(collection(db, "postReports"), where("clubId", "==", clubId))),
    getDocs(query(collection(db, "commentReports"), where("clubId", "==", clubId)))
  ]);

  const rawPostReports = postReportsSnap.docs.map((d) => ({
    id: d.id,
    targetType: "post",
    ...d.data()
  }));

  const enrichedPostReports = await Promise.all(
    rawPostReports.map(async (report) => {
      if (report.targetPreview || report.targetTitle || !report.postId) {
        return report;
      }
      try {
        const postSnap = await getDoc(doc(db, "posts", report.postId));
        if (postSnap.exists()) {
          const postData = postSnap.data();
          return {
            ...report,
            targetTitle: postData.title || "",
            targetPreview: String(postData.content || "").slice(0, 260),
            targetAuthorName: postData.authorName || ""
          };
        }
      } catch {
        // Ignora caso post já tenha sido apagado ou sem acesso
      }
      return {
        ...report,
        targetPreview: report.targetPreview || "Publicação indisponível ou já removida."
      };
    })
  );

  const commentReports = commentReportsSnap.docs.map((d) => ({
    id: d.id,
    targetType: "comment",
    ...d.data()
  }));

  return [...enrichedPostReports, ...commentReports];
}

// Excluir post ou comentário denunciado e marcar denúncia como resolvida.
export async function deleteReportedContentAndResolve(clubId, report) {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error("Você precisa estar conectado.");

  const clubData = (await getDoc(doc(db, "clubs", clubId))).data();
  const admin = await isClubAdmin(clubId, clubData, currentUser.uid);
  if (!admin) throw new Error("Somente administradores podem moderar denúncias.");

  if (report.targetType === "post" && report.postId) {
    await deleteDoc(doc(db, "posts", report.postId));
    await updateDoc(doc(db, "postReports", report.id), {
      status: "resolved",
      resolvedAt: serverTimestamp()
    });
  } else if (report.targetType === "comment" && report.commentId) {
    await deleteDoc(doc(db, "comments", report.commentId));
    await updateDoc(doc(db, "commentReports", report.id), {
      status: "resolved",
      resolvedAt: serverTimestamp()
    });
  }
}

export async function dismissClubReport(report) {
  const colName = report.targetType === "comment" ? "commentReports" : "postReports";
  await updateDoc(doc(db, colName, report.id), {
    status: "dismissed",
    resolvedAt: serverTimestamp()
  });
}


export async function deleteClubReport(report) {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("Você precisa estar conectado.");
  }

  const clubSnap = await getDoc(doc(db, "clubs", report.clubId));
  const clubData = clubSnap.exists() ? clubSnap.data() : null;
  const admin = await isClubAdmin(report.clubId, clubData, currentUser.uid);

  if (!admin) {
    throw new Error("Somente administradores podem excluir denúncias.");
  }

  const colName =
    report.targetType === "comment" ? "commentReports" : "postReports";
  await deleteDoc(doc(db, colName, report.id));
}