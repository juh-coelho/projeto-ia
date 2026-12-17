import {
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from "firebase/firestore";
import { db } from "../firebase";

/**
 * Normaliza o objeto `poll` retornado pelo Firestore
 */
export function normalizePoll(rawPoll) {
  if (!rawPoll || typeof rawPoll !== "object") return null;

  const closesAtDate = rawPoll.closesAt?.toDate
    ? rawPoll.closesAt.toDate()
    : rawPoll.closesAt instanceof Date
    ? rawPoll.closesAt
    : null;

  const closedManually = Boolean(rawPoll.closedManually);
  const expiredByDate = closesAtDate ? new Date() > closesAtDate : false;
  const isClosed = closedManually || expiredByDate;

  const options = Array.isArray(rawPoll.options)
    ? rawPoll.options.map((opt, idx) => ({
        id: opt.id || `opt_${idx}`,
        text: opt.text || "",
        voterIds: Array.isArray(opt.voterIds) ? opt.voterIds : [],
      }))
    : [];

  const uniqueVoters = new Set();
  options.forEach((opt) =>
    opt.voterIds.forEach((uid) => uniqueVoters.add(uid))
  );

  return {
    question: rawPoll.question || "",
    allowMultiple: Boolean(rawPoll.allowMultiple),
    closesAt: closesAtDate,
    closedManually,
    isClosed,
    options,
    totalVoters:
      typeof rawPoll.totalVoters === "number"
        ? rawPoll.totalVoters
        : uniqueVoters.size,
  };
}

/**
 * Monta o payload de votação vindo da criação de publicação para salvar em `posts`
 */
export function buildPollPayload(pollInput) {
  if (!pollInput || !pollInput.enabled) return null;

  const cleanOptions = (pollInput.options || [])
    .map((text) => text.trim())
    .filter(Boolean)
    .slice(0, 10)
    .map((text, index) => ({
      id: `opt_${Date.now()}_${index}`,
      text,
      voterIds: [],
    }));

  if (cleanOptions.length < 2) {
    throw new Error("A votação precisa de pelo menos 2 opções válidas.");
  }

  let closesAtTimestamp = null;
  if (pollInput.closesAt) {
    const parsedDate = new Date(pollInput.closesAt);
    if (!Number.isNaN(parsedDate.getTime())) {
      closesAtTimestamp = Timestamp.fromDate(parsedDate);
    }
  }

  return {
    question: (pollInput.question || "").trim(),
    allowMultiple: Boolean(pollInput.allowMultiple),
    closesAt: closesAtTimestamp,
    closedManually: false,
    options: cleanOptions,
    totalVoters: 0,
  };
}

/**
 * Escuta em tempo real as atualizações de um post em `posts` (inclui a enquete)
 */
export function subscribeToClubPost(postId, callback, onError) {
  const postRef = doc(db, "posts", postId);
  return onSnapshot(
    postRef,
    (snap) => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      const data = snap.data();
      callback({
        id: snap.id,
        ...data,
        poll: normalizePoll(data.poll),
      });
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

/**
 * Encerra manualmente uma enquete (apenas o autor da publicação)
 */
export async function closePollManually({ postId, rawPoll }) {
  if (!postId) throw new Error("Publicação inválida.");
  const postRef = doc(db, "posts", postId);

  const updatedPollRaw = {
    ...(rawPoll || {}),
    closedManually: true,
    closedAt: serverTimestamp(),
  };

  await updateDoc(postRef, {
    poll: updatedPollRaw,
  });

  return normalizePoll(updatedPollRaw);
}

/**
 * Registra, altera ou remove o voto do usuário na enquete via transação
 */
export async function voteOnPoll({
  postId,
  userId,
  isMember,
  selectedOptionIds,
}) {
  if (!userId) throw new Error("Você precisa estar logado para votar.");
  if (!isMember) throw new Error("Apenas membros do clube podem votar.");

  const postRef = doc(db, "posts", postId);

  return runTransaction(db, async (transaction) => {
    const postSnap = await transaction.get(postRef);
    if (!postSnap.exists()) {
      throw new Error("Publicação não encontrada.");
    }

    const postData = postSnap.data();
    const rawPoll = postData.poll;
    const poll = normalizePoll(rawPoll);

    if (!poll) {
      throw new Error("Esta publicação não possui votação.");
    }

    if (poll.isClosed) {
      throw new Error("Esta votação já foi encerrada.");
    }

    const validIds = new Set(poll.options.map((o) => o.id));
    let chosen = Array.from(
      new Set((selectedOptionIds || []).filter((id) => validIds.has(id)))
    );

    if (!poll.allowMultiple && chosen.length > 1) {
      chosen = [chosen[0]];
    }

    const chosenSet = new Set(chosen);

    const updatedOptions = poll.options.map((opt) => {
      const withoutUser = opt.voterIds.filter((uid) => uid !== userId);
      if (chosenSet.has(opt.id)) {
        withoutUser.push(userId);
      }
      return {
        id: opt.id,
        text: opt.text,
        voterIds: withoutUser,
      };
    });

    const uniqueVoters = new Set();
    updatedOptions.forEach((opt) => {
      opt.voterIds.forEach((uid) => uniqueVoters.add(uid));
    });

    const updatedPollRaw = {
      ...rawPoll,
      question: poll.question,
      allowMultiple: poll.allowMultiple,
      closesAt: rawPoll?.closesAt ?? null,
      closedManually: Boolean(rawPoll?.closedManually),
      options: updatedOptions,
      totalVoters: uniqueVoters.size,
    };

    transaction.update(postRef, {
      poll: updatedPollRaw,
    });

    return {
      ...postData,
      id: postSnap.id,
      poll: normalizePoll(updatedPollRaw),
    };
  });
}