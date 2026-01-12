/**
 * Study Store
 * 
 * Zustand store for managing study data including:
 * - Flashcards and decks
 * - Quizzes and results
 * - Study progress and statistics
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { nanoid } from "nanoid";

// =============================================================================
// Types
// =============================================================================

export interface Flashcard {
  id: string;
  question: string;
  answer: string;
  source?: string;
  difficulty: "easy" | "medium" | "hard";
  // Spaced repetition data
  nextReview: Date;
  interval: number; // days until next review
  easeFactor: number;
  reviewCount: number;
  lastReviewed?: Date;
}

export interface FlashcardDeck {
  id: string;
  name: string;
  description?: string;
  cards: Flashcard[];
  createdAt: Date;
  updatedAt: Date;
  documentSources: string[];
}

export interface QuizQuestion {
  id: string;
  type: "multiple-choice" | "true-false" | "fill-blank";
  question: string;
  options?: string[]; // For multiple choice
  correctAnswer: string;
  explanation?: string;
  source?: string;
  userAnswer?: string;
  isCorrect?: boolean;
}

export interface Quiz {
  id: string;
  title: string;
  questions: QuizQuestion[];
  documentSources: string[];
  createdAt: Date;
  completedAt?: Date;
  score?: number;
  totalQuestions: number;
  timeTaken?: number; // seconds
}

export interface StudySession {
  id: string;
  type: "flashcard" | "quiz" | "chat" | "search";
  startTime: Date;
  endTime?: Date;
  duration: number; // minutes
  itemsStudied: number;
  correctAnswers?: number;
}

export interface DailyStudyStats {
  date: string; // YYYY-MM-DD
  studyTime: number; // minutes
  flashcardsReviewed: number;
  quizzesTaken: number;
  chatMessages: number;
  searchQueries: number;
}

// Serializable types for localStorage
interface SerializableFlashcard extends Omit<Flashcard, "nextReview" | "lastReviewed"> {
  nextReview: string;
  lastReviewed?: string;
}

interface SerializableFlashcardDeck extends Omit<FlashcardDeck, "cards" | "createdAt" | "updatedAt"> {
  cards: SerializableFlashcard[];
  createdAt: string;
  updatedAt: string;
}

interface SerializableQuiz extends Omit<Quiz, "createdAt" | "completedAt"> {
  createdAt: string;
  completedAt?: string;
}

interface SerializableStudySession extends Omit<StudySession, "startTime" | "endTime"> {
  startTime: string;
  endTime?: string;
}

// =============================================================================
// Store State
// =============================================================================

interface StudyState {
  // Flashcards
  decks: FlashcardDeck[];
  currentDeckId: string | null;
  currentCardIndex: number;
  isStudyingFlashcards: boolean;
  
  // Quizzes
  quizzes: Quiz[];
  currentQuizId: string | null;
  currentQuestionIndex: number;
  isTakingQuiz: boolean;
  quizTimeRemaining: number | null;
  
  // Study Progress
  studySessions: StudySession[];
  dailyStats: DailyStudyStats[];
  currentStreak: number;
  longestStreak: number;
  
  // Recent searches
  recentSearches: string[];
  
  // Actions - Flashcards
  createDeck: (name: string, cards?: Omit<Flashcard, "id" | "nextReview" | "interval" | "easeFactor" | "reviewCount">[], documentSources?: string[]) => string;
  deleteDeck: (deckId: string) => void;
  addCardToDeck: (deckId: string, card: Omit<Flashcard, "id" | "nextReview" | "interval" | "easeFactor" | "reviewCount">) => void;
  updateCard: (deckId: string, cardId: string, updates: Partial<Flashcard>) => void;
  deleteCard: (deckId: string, cardId: string) => void;
  startFlashcardStudy: (deckId: string) => void;
  endFlashcardStudy: () => void;
  reviewCard: (cardId: string, rating: "again" | "hard" | "good" | "easy") => void;
  nextCard: () => void;
  
  // Actions - Quizzes
  createQuiz: (title: string, questions: QuizQuestion[], documentSources?: string[]) => string;
  deleteQuiz: (quizId: string) => void;
  startQuiz: (quizId: string, timeLimit?: number) => void;
  endQuiz: () => void;
  resetQuizAnswers: (quizId: string) => void;
  answerQuestion: (questionId: string, answer: string) => void;
  nextQuestion: () => void;
  previousQuestion: () => void;
  
  // Actions - Study Progress
  logStudySession: (session: Omit<StudySession, "id">) => void;
  updateDailyStats: (updates: Partial<Omit<DailyStudyStats, "date">>) => void;
  
  // Actions - Search
  addRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
  
  // Computed getters
  getDueCards: (deckId: string) => Flashcard[];
  getTodayStats: () => DailyStudyStats;
  getWeeklyStats: () => DailyStudyStats[];
  getMasteredCardsCount: () => number;
  getAverageQuizScore: () => number;
}

// =============================================================================
// Helper Functions
// =============================================================================

const getTodayKey = () => new Date().toISOString().split("T")[0];

const getDefaultDailyStats = (date: string): DailyStudyStats => ({
  date,
  studyTime: 0,
  flashcardsReviewed: 0,
  quizzesTaken: 0,
  chatMessages: 0,
  searchQueries: 0,
});

const calculateNextReview = (
  card: Flashcard,
  rating: "again" | "hard" | "good" | "easy"
): { nextReview: Date; interval: number; easeFactor: number } => {
  // Simplified spaced repetition algorithm (SM-2 inspired)
  const ratingMultipliers = {
    again: 0,
    hard: 0.5,
    good: 1,
    easy: 1.5,
  };
  
  const baseIntervals = {
    again: 1 / 1440, // 1 minute in days
    hard: 10 / 1440, // 10 minutes in days
    good: 1, // 1 day
    easy: 4, // 4 days
  };
  
  let newInterval: number;
  let newEaseFactor = card.easeFactor;
  
  if (card.reviewCount === 0 || rating === "again") {
    newInterval = baseIntervals[rating];
  } else {
    newInterval = card.interval * card.easeFactor * ratingMultipliers[rating];
    newInterval = Math.max(newInterval, baseIntervals[rating]);
  }
  
  // Adjust ease factor
  if (rating === "again") {
    newEaseFactor = Math.max(1.3, card.easeFactor - 0.2);
  } else if (rating === "hard") {
    newEaseFactor = Math.max(1.3, card.easeFactor - 0.15);
  } else if (rating === "easy") {
    newEaseFactor = card.easeFactor + 0.15;
  }
  
  const nextReview = new Date();
  nextReview.setTime(nextReview.getTime() + newInterval * 24 * 60 * 60 * 1000);
  
  return {
    nextReview,
    interval: newInterval,
    easeFactor: newEaseFactor,
  };
};

// =============================================================================
// Serialization
// =============================================================================

const serializeDeck = (deck: FlashcardDeck): SerializableFlashcardDeck => ({
  ...deck,
  createdAt: deck.createdAt.toISOString(),
  updatedAt: deck.updatedAt.toISOString(),
  cards: deck.cards.map((card) => ({
    ...card,
    nextReview: card.nextReview.toISOString(),
    lastReviewed: card.lastReviewed?.toISOString(),
  })),
});

const deserializeDeck = (deck: SerializableFlashcardDeck): FlashcardDeck => ({
  ...deck,
  createdAt: new Date(deck.createdAt),
  updatedAt: new Date(deck.updatedAt),
  cards: deck.cards.map((card) => ({
    ...card,
    nextReview: new Date(card.nextReview),
    lastReviewed: card.lastReviewed ? new Date(card.lastReviewed) : undefined,
  })),
});

const serializeQuiz = (quiz: Quiz): SerializableQuiz => ({
  ...quiz,
  createdAt: quiz.createdAt.toISOString(),
  completedAt: quiz.completedAt?.toISOString(),
});

const deserializeQuiz = (quiz: SerializableQuiz): Quiz => ({
  ...quiz,
  createdAt: new Date(quiz.createdAt),
  completedAt: quiz.completedAt ? new Date(quiz.completedAt) : undefined,
});

const serializeSession = (session: StudySession): SerializableStudySession => ({
  ...session,
  startTime: session.startTime.toISOString(),
  endTime: session.endTime?.toISOString(),
});

const deserializeSession = (session: SerializableStudySession): StudySession => ({
  ...session,
  startTime: new Date(session.startTime),
  endTime: session.endTime ? new Date(session.endTime) : undefined,
});

// =============================================================================
// Store Implementation
// =============================================================================

export const useStudyStore = create<StudyState>()(
  persist(
    (set, get) => ({
      // Initial State
      decks: [],
      currentDeckId: null,
      currentCardIndex: 0,
      isStudyingFlashcards: false,
      
      quizzes: [],
      currentQuizId: null,
      currentQuestionIndex: 0,
      isTakingQuiz: false,
      quizTimeRemaining: null,
      
      studySessions: [],
      dailyStats: [],
      currentStreak: 0,
      longestStreak: 0,
      
      recentSearches: [],
      
      // Flashcard Actions
      createDeck: (name, cards = [], documentSources = []) => {
        const id = nanoid();
        const now = new Date();
        
        const newDeck: FlashcardDeck = {
          id,
          name,
          cards: cards.map((card) => ({
            ...card,
            id: nanoid(),
            nextReview: new Date(),
            interval: 0,
            easeFactor: 2.5,
            reviewCount: 0,
          })),
          createdAt: now,
          updatedAt: now,
          documentSources,
        };
        
        set((state) => ({
          decks: [newDeck, ...state.decks],
        }));
        
        return id;
      },
      
      deleteDeck: (deckId) => {
        set((state) => ({
          decks: state.decks.filter((d) => d.id !== deckId),
          currentDeckId: state.currentDeckId === deckId ? null : state.currentDeckId,
        }));
      },
      
      addCardToDeck: (deckId, card) => {
        const newCard: Flashcard = {
          ...card,
          id: nanoid(),
          nextReview: new Date(),
          interval: 0,
          easeFactor: 2.5,
          reviewCount: 0,
        };
        
        set((state) => ({
          decks: state.decks.map((deck) =>
            deck.id === deckId
              ? {
                  ...deck,
                  cards: [...deck.cards, newCard],
                  updatedAt: new Date(),
                }
              : deck
          ),
        }));
      },
      
      updateCard: (deckId, cardId, updates) => {
        set((state) => ({
          decks: state.decks.map((deck) =>
            deck.id === deckId
              ? {
                  ...deck,
                  cards: deck.cards.map((card) =>
                    card.id === cardId ? { ...card, ...updates } : card
                  ),
                  updatedAt: new Date(),
                }
              : deck
          ),
        }));
      },
      
      deleteCard: (deckId, cardId) => {
        set((state) => ({
          decks: state.decks.map((deck) =>
            deck.id === deckId
              ? {
                  ...deck,
                  cards: deck.cards.filter((c) => c.id !== cardId),
                  updatedAt: new Date(),
                }
              : deck
          ),
        }));
      },
      
      startFlashcardStudy: (deckId) => {
        set({
          currentDeckId: deckId,
          currentCardIndex: 0,
          isStudyingFlashcards: true,
        });
      },
      
      endFlashcardStudy: () => {
        set({
          isStudyingFlashcards: false,
          currentCardIndex: 0,
        });
      },
      
      reviewCard: (cardId, rating) => {
        const { currentDeckId, decks } = get();
        if (!currentDeckId) return;
        
        const deck = decks.find((d) => d.id === currentDeckId);
        const card = deck?.cards.find((c) => c.id === cardId);
        if (!card) return;
        
        const { nextReview, interval, easeFactor } = calculateNextReview(card, rating);
        
        set((state) => ({
          decks: state.decks.map((d) =>
            d.id === currentDeckId
              ? {
                  ...d,
                  cards: d.cards.map((c) =>
                    c.id === cardId
                      ? {
                          ...c,
                          nextReview,
                          interval,
                          easeFactor,
                          reviewCount: c.reviewCount + 1,
                          lastReviewed: new Date(),
                        }
                      : c
                  ),
                }
              : d
          ),
        }));
        
        // Update daily stats
        get().updateDailyStats({ flashcardsReviewed: 1 });
      },
      
      nextCard: () => {
        const { currentDeckId, currentCardIndex, decks } = get();
        if (!currentDeckId) return;
        
        const deck = decks.find((d) => d.id === currentDeckId);
        if (!deck) return;
        
        const dueCards = get().getDueCards(currentDeckId);
        if (currentCardIndex < dueCards.length - 1) {
          set({ currentCardIndex: currentCardIndex + 1 });
        }
      },
      
      // Quiz Actions
      createQuiz: (title, questions, documentSources = []) => {
        const id = nanoid();
        
        const newQuiz: Quiz = {
          id,
          title,
          questions: questions.map((q) => ({ ...q, id: nanoid() })),
          documentSources,
          createdAt: new Date(),
          totalQuestions: questions.length,
        };
        
        set((state) => ({
          quizzes: [newQuiz, ...state.quizzes],
        }));
        
        return id;
      },
      
      deleteQuiz: (quizId) => {
        set((state) => ({
          quizzes: state.quizzes.filter((q) => q.id !== quizId),
          currentQuizId: state.currentQuizId === quizId ? null : state.currentQuizId,
        }));
      },
      
      startQuiz: (quizId, timeLimit) => {
        set({
          currentQuizId: quizId,
          currentQuestionIndex: 0,
          isTakingQuiz: true,
          quizTimeRemaining: timeLimit ?? null,
        });
      },
      
      endQuiz: () => {
        const { currentQuizId, quizzes } = get();
        if (!currentQuizId) return;
        
        const quiz = quizzes.find((q) => q.id === currentQuizId);
        if (!quiz) return;
        
        // Calculate score
        const correctAnswers = quiz.questions.filter((q) => q.isCorrect).length;
        const score = Math.round((correctAnswers / quiz.totalQuestions) * 100);
        
        set((state) => ({
          quizzes: state.quizzes.map((q) =>
            q.id === currentQuizId
              ? {
                  ...q,
                  completedAt: new Date(),
                  score,
                }
              : q
          ),
          isTakingQuiz: false,
          currentQuestionIndex: 0,
        }));
        
        // Update daily stats
        get().updateDailyStats({ quizzesTaken: 1 });
      },
      
      resetQuizAnswers: (quizId) => {
        set((state) => ({
          quizzes: state.quizzes.map((quiz) =>
            quiz.id === quizId
              ? {
                  ...quiz,
                  completedAt: undefined,
                  score: undefined,
                  questions: quiz.questions.map((q) => ({
                    ...q,
                    userAnswer: undefined,
                    isCorrect: undefined,
                  })),
                }
              : quiz
          ),
        }));
      },
      
      answerQuestion: (questionId, answer) => {
        const { currentQuizId, quizzes } = get();
        if (!currentQuizId) return;
        
        set((state) => ({
          quizzes: state.quizzes.map((quiz) =>
            quiz.id === currentQuizId
              ? {
                  ...quiz,
                  questions: quiz.questions.map((q) =>
                    q.id === questionId
                      ? {
                          ...q,
                          userAnswer: answer,
                          isCorrect: answer.toLowerCase().trim() === q.correctAnswer.toLowerCase().trim(),
                        }
                      : q
                  ),
                }
              : quiz
          ),
        }));
      },
      
      nextQuestion: () => {
        const { currentQuizId, currentQuestionIndex, quizzes } = get();
        if (!currentQuizId) return;
        
        const quiz = quizzes.find((q) => q.id === currentQuizId);
        if (!quiz) return;
        
        if (currentQuestionIndex < quiz.questions.length - 1) {
          set({ currentQuestionIndex: currentQuestionIndex + 1 });
        }
      },
      
      previousQuestion: () => {
        const { currentQuestionIndex } = get();
        if (currentQuestionIndex > 0) {
          set({ currentQuestionIndex: currentQuestionIndex - 1 });
        }
      },
      
      // Study Progress Actions
      logStudySession: (session) => {
        const newSession: StudySession = {
          ...session,
          id: nanoid(),
        };
        
        set((state) => ({
          studySessions: [newSession, ...state.studySessions].slice(0, 100), // Keep last 100 sessions
        }));
      },
      
      updateDailyStats: (updates) => {
        const today = getTodayKey();
        
        set((state) => {
          const existingIndex = state.dailyStats.findIndex((s) => s.date === today);
          
          if (existingIndex >= 0) {
            const existing = state.dailyStats[existingIndex];
            const updated = {
              ...existing,
              studyTime: existing.studyTime + (updates.studyTime ?? 0),
              flashcardsReviewed: existing.flashcardsReviewed + (updates.flashcardsReviewed ?? 0),
              quizzesTaken: existing.quizzesTaken + (updates.quizzesTaken ?? 0),
              chatMessages: existing.chatMessages + (updates.chatMessages ?? 0),
              searchQueries: existing.searchQueries + (updates.searchQueries ?? 0),
            };
            
            const newStats = [...state.dailyStats];
            newStats[existingIndex] = updated;
            return { dailyStats: newStats };
          }
          
          const newStats = getDefaultDailyStats(today);
          return {
            dailyStats: [
              {
                ...newStats,
                ...updates,
              },
              ...state.dailyStats,
            ].slice(0, 365), // Keep 1 year of data
          };
        });
        
        // Update streak
        set((state) => {
          const today = getTodayKey();
          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          const yesterdayKey = yesterday.toISOString().split("T")[0];
          
          const hasStudiedToday = state.dailyStats.some(
            (s) => s.date === today && (s.studyTime > 0 || s.flashcardsReviewed > 0 || s.quizzesTaken > 0)
          );
          const hasStudiedYesterday = state.dailyStats.some(
            (s) => s.date === yesterdayKey && (s.studyTime > 0 || s.flashcardsReviewed > 0 || s.quizzesTaken > 0)
          );
          
          let newStreak = state.currentStreak;
          if (hasStudiedToday && hasStudiedYesterday) {
            newStreak = state.currentStreak + 1;
          } else if (hasStudiedToday && !hasStudiedYesterday) {
            newStreak = 1;
          }
          
          return {
            currentStreak: newStreak,
            longestStreak: Math.max(state.longestStreak, newStreak),
          };
        });
      },
      
      // Search Actions
      addRecentSearch: (query) => {
        set((state) => ({
          recentSearches: [
            query,
            ...state.recentSearches.filter((s) => s !== query),
          ].slice(0, 10),
        }));
        get().updateDailyStats({ searchQueries: 1 });
      },
      
      clearRecentSearches: () => {
        set({ recentSearches: [] });
      },
      
      // Computed Getters
      getDueCards: (deckId) => {
        const deck = get().decks.find((d) => d.id === deckId);
        if (!deck) return [];
        
        const now = new Date();
        return deck.cards
          .filter((card) => card.nextReview <= now)
          .sort((a, b) => a.nextReview.getTime() - b.nextReview.getTime());
      },
      
      getTodayStats: () => {
        const today = getTodayKey();
        return get().dailyStats.find((s) => s.date === today) ?? getDefaultDailyStats(today);
      },
      
      getWeeklyStats: () => {
        const stats: DailyStudyStats[] = [];
        const today = new Date();
        
        for (let i = 6; i >= 0; i--) {
          const date = new Date(today);
          date.setDate(date.getDate() - i);
          const dateKey = date.toISOString().split("T")[0];
          
          const existing = get().dailyStats.find((s) => s.date === dateKey);
          stats.push(existing ?? getDefaultDailyStats(dateKey));
        }
        
        return stats;
      },
      
      getMasteredCardsCount: () => {
        return get().decks.reduce((total, deck) => {
          return total + deck.cards.filter((card) => card.interval >= 21).length; // 21+ days = mastered
        }, 0);
      },
      
      getAverageQuizScore: () => {
        const completedQuizzes = get().quizzes.filter((q) => q.score !== undefined);
        if (completedQuizzes.length === 0) return 0;
        
        const totalScore = completedQuizzes.reduce((sum, q) => sum + (q.score ?? 0), 0);
        return Math.round(totalScore / completedQuizzes.length);
      },
    }),
    {
      name: "study-assistant-study-data",
      storage: {
        getItem: (name) => {
          const str = localStorage.getItem(name);
          if (!str) return null;
          const parsed = JSON.parse(str);
          return {
            state: {
              ...parsed.state,
              decks: parsed.state.decks?.map(deserializeDeck) ?? [],
              quizzes: parsed.state.quizzes?.map(deserializeQuiz) ?? [],
              studySessions: parsed.state.studySessions?.map(deserializeSession) ?? [],
            },
            version: parsed.version,
          };
        },
        setItem: (name, value) => {
          const serialized = {
            state: {
              ...value.state,
              decks: value.state.decks?.map(serializeDeck) ?? [],
              quizzes: value.state.quizzes?.map(serializeQuiz) ?? [],
              studySessions: value.state.studySessions?.map(serializeSession) ?? [],
            },
            version: value.version,
          };
          localStorage.setItem(name, JSON.stringify(serialized));
        },
        removeItem: (name) => localStorage.removeItem(name),
      },
      partialize: (state) => ({
        decks: state.decks,
        quizzes: state.quizzes,
        studySessions: state.studySessions,
        dailyStats: state.dailyStats,
        currentStreak: state.currentStreak,
        longestStreak: state.longestStreak,
        recentSearches: state.recentSearches,
      }),
    }
  )
);
