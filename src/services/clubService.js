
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

// Buscar participação de um usuário.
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

// Buscar membros de um clube.
export async function getClubMembers(clubId) {
  const membersQuery = query(
    collection(db, "clubMembers"),
    where("clubId", "==", clubId)
  );

  const snapshot = await getDocs(membersQuery);

  return Promise.all(
    snapshot.docs.map(async (document) => {
      const memberData = document.data();

      const name = await getUserPublicName(
        memberData.userId,
        memberData.name || "Usuário"
      );

      return {
        id: document.id,
        ...memberData,
        name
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

  await ensureCreatorMembership(clubId, clubData);
  await ensureGeneralArea(clubId);

  const creatorName = await getUserPublicName(
    clubData.creatorId,
    clubData.creatorName || "Criador"
  );

  return {
    id: clubSnapshot.id,
    ...clubData,
    creatorName
  };
}

// ----------------------------------------
// CICLOS
// ----------------------------------------

function convertToDate(value) {
  if (value instanceof Date) return value;

  if (value?.toDate) return value.toDate();

  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value);

    if (!Number.isNaN(date.getTime())) {
      return date;
    }
  }

  return null;
}

function getCycleStatus(cycle) {
  const now = new Date();
  const start = convertToDate(cycle.startAt);
  const end = convertToDate(cycle.endAt);

  if (!start || !end) return "scheduled";

  if (now < start) return "scheduled";
  if (now > end) return "finished";

  return "active";
}

function sortCycles(cycles) {
  return cycles.sort((a, b) => {
    const statusA = getCycleStatus(a);
    const statusB = getCycleStatus(b);

    // O ciclo ativo aparece primeiro.
    if (statusA === "active" && statusB !== "active") return -1;
    if (statusB === "active" && statusA !== "active") return 1;

    const dateA = convertToDate(a.startAt)?.getTime() || 0;
    const dateB = convertToDate(b.startAt)?.getTime() || 0;

    return dateB - dateA;
  });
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
// Datas podem ser Date, string ou Timestamp.
export async function createClubCycle(clubId, cycleData) {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Você precisa estar conectado.");
  }

  const club = await getClubById(clubId);

  if (!club) {
    throw new Error("Clube não encontrado.");
  }

  if (club.format !== "cycles") {
    throw new Error("Este clube não funciona por ciclos.");
  }

  const membership = await getClubMembership(clubId, user.uid);

  if (!membership || membership.role !== "admin") {
    throw new Error("Somente administradores podem criar ciclos.");
  }

  const title = cycleData.title?.trim();

  if (!title) {
    throw new Error("Informe o nome do ciclo.");
  }

  const startDate = convertToDate(cycleData.startAt);
  const endDate = convertToDate(cycleData.endAt);

  if (!startDate || !endDate) {
    throw new Error("Informe as datas de início e término.");
  }

  if (startDate > endDate) {
    throw new Error("A data de término precisa ser posterior à de início.");
  }

  const existingCycles = await getClubCycles(clubId);

  // Não permite períodos sobrepostos.
  const hasOverlap = existingCycles.some((cycle) => {
    const existingStart = convertToDate(cycle.startAt);
    const existingEnd = convertToDate(cycle.endAt);

    if (!existingStart || !existingEnd) return false;

    return startDate <= existingEnd && endDate >= existingStart;
  });

  if (hasOverlap) {
    throw new Error("Este período se sobrepõe ao de outro ciclo.");
  }

  const cycleRef = await addDoc(collection(db, "cycles"), {
    clubId,
    title,
    description: cycleData.description?.trim() || "",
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

// Sair de um clube.
export async function leaveClub(clubId, user) {
  const club = await getClubById(clubId);

  if (!club) {
    throw new Error("Clube não encontrado.");
  }

  if (club.creatorId === user.uid) {
    throw new Error("O criador não pode sair do clube por aqui.");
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

// Buscar solicitações pendentes.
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

// Verificar solicitação pendente.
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
