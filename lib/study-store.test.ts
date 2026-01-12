/**
 * Tests for the Study Store
 * 
 * Tests the core functionality of:
 * - Flashcard deck management
 * - Spaced repetition logic
 * - Quiz management
 * - Daily stats tracking
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import { act } from "@testing-library/react";

// Mock localStorage before importing the store
const mockStorage: Record<string, string> = {};
vi.spyOn(Storage.prototype, "getItem").mockImplementation((key) => mockStorage[key] || null);
vi.spyOn(Storage.prototype, "setItem").mockImplementation((key, value) => {
  mockStorage[key] = value;
});
vi.spyOn(Storage.prototype, "removeItem").mockImplementation((key) => {
  delete mockStorage[key];
});

// Import the store after mocking
import { useStudyStore } from "@/lib/study-store";

describe("Study Store", () => {
  beforeEach(() => {
    // Clear the store state before each test
    const store = useStudyStore.getState();
    useStudyStore.setState({
      decks: [],
      quizzes: [],
      studySessions: [],
      dailyStats: [],
      currentStreak: 0,
      longestStreak: 0,
      recentSearches: [],
      currentDeckId: null,
      currentCardIndex: 0,
      isStudyingFlashcards: false,
      currentQuizId: null,
      currentQuestionIndex: 0,
      isTakingQuiz: false,
      quizTimeRemaining: null,
    });
  });

  describe("Flashcard Deck Management", () => {
    it("should create a new deck with cards", () => {
      const store = useStudyStore.getState();
      
      const deckId = store.createDeck("Test Deck", [
        { question: "Q1", answer: "A1", difficulty: "medium" },
        { question: "Q2", answer: "A2", difficulty: "easy" },
      ]);

      const state = useStudyStore.getState();
      expect(state.decks).toHaveLength(1);
      expect(state.decks[0].name).toBe("Test Deck");
      expect(state.decks[0].cards).toHaveLength(2);
      expect(state.decks[0].cards[0].question).toBe("Q1");
      expect(state.decks[0].cards[0].easeFactor).toBe(2.5);
      expect(state.decks[0].cards[0].interval).toBe(0);
      expect(state.decks[0].cards[0].reviewCount).toBe(0);
    });

    it("should delete a deck", () => {
      const store = useStudyStore.getState();
      const deckId = store.createDeck("Test Deck");
      
      expect(useStudyStore.getState().decks).toHaveLength(1);
      
      store.deleteDeck(deckId);
      
      expect(useStudyStore.getState().decks).toHaveLength(0);
    });

    it("should add a card to a deck", () => {
      const store = useStudyStore.getState();
      const deckId = store.createDeck("Test Deck");
      
      store.addCardToDeck(deckId, {
        question: "New Q",
        answer: "New A",
        difficulty: "hard",
      });

      const state = useStudyStore.getState();
      expect(state.decks[0].cards).toHaveLength(1);
      expect(state.decks[0].cards[0].question).toBe("New Q");
      expect(state.decks[0].cards[0].difficulty).toBe("hard");
    });

    it("should update a card in a deck", () => {
      const store = useStudyStore.getState();
      const deckId = store.createDeck("Test Deck", [
        { question: "Q1", answer: "A1", difficulty: "medium" },
      ]);

      const cardId = useStudyStore.getState().decks[0].cards[0].id;
      
      store.updateCard(deckId, cardId, {
        question: "Updated Q",
        answer: "Updated A",
      });

      const state = useStudyStore.getState();
      expect(state.decks[0].cards[0].question).toBe("Updated Q");
      expect(state.decks[0].cards[0].answer).toBe("Updated A");
    });

    it("should delete a card from a deck", () => {
      const store = useStudyStore.getState();
      const deckId = store.createDeck("Test Deck", [
        { question: "Q1", answer: "A1", difficulty: "medium" },
        { question: "Q2", answer: "A2", difficulty: "medium" },
      ]);

      const cardId = useStudyStore.getState().decks[0].cards[0].id;
      
      store.deleteCard(deckId, cardId);

      const state = useStudyStore.getState();
      expect(state.decks[0].cards).toHaveLength(1);
      expect(state.decks[0].cards[0].question).toBe("Q2");
    });
  });

  describe("Flashcard Study Mode", () => {
    it("should start flashcard study", () => {
      const store = useStudyStore.getState();
      const deckId = store.createDeck("Test Deck", [
        { question: "Q1", answer: "A1", difficulty: "medium" },
      ]);

      store.startFlashcardStudy(deckId);

      const state = useStudyStore.getState();
      expect(state.isStudyingFlashcards).toBe(true);
      expect(state.currentDeckId).toBe(deckId);
      expect(state.currentCardIndex).toBe(0);
    });

    it("should end flashcard study", () => {
      const store = useStudyStore.getState();
      const deckId = store.createDeck("Test Deck");
      store.startFlashcardStudy(deckId);
      
      store.endFlashcardStudy();

      const state = useStudyStore.getState();
      expect(state.isStudyingFlashcards).toBe(false);
      expect(state.currentCardIndex).toBe(0);
    });

    it("should review a card and update spaced repetition data", () => {
      const store = useStudyStore.getState();
      const deckId = store.createDeck("Test Deck", [
        { question: "Q1", answer: "A1", difficulty: "medium" },
      ]);
      store.startFlashcardStudy(deckId);

      const cardId = useStudyStore.getState().decks[0].cards[0].id;
      
      store.reviewCard(cardId, "good");

      const state = useStudyStore.getState();
      const card = state.decks[0].cards[0];
      expect(card.reviewCount).toBe(1);
      expect(card.lastReviewed).toBeDefined();
      expect(card.interval).toBeGreaterThan(0);
    });

    it("should get due cards correctly", () => {
      const store = useStudyStore.getState();
      const deckId = store.createDeck("Test Deck", [
        { question: "Q1", answer: "A1", difficulty: "medium" },
        { question: "Q2", answer: "A2", difficulty: "medium" },
      ]);

      // New cards should be due immediately
      const dueCards = store.getDueCards(deckId);
      expect(dueCards).toHaveLength(2);
    });
  });

  describe("Quiz Management", () => {
    it("should create a new quiz", () => {
      const store = useStudyStore.getState();
      
      const quizId = store.createQuiz("Test Quiz", [
        {
          id: "q1",
          type: "multiple-choice",
          question: "What is 2+2?",
          options: ["3", "4", "5", "6"],
          correctAnswer: "4",
        },
      ]);

      const state = useStudyStore.getState();
      expect(state.quizzes).toHaveLength(1);
      expect(state.quizzes[0].title).toBe("Test Quiz");
      expect(state.quizzes[0].questions).toHaveLength(1);
      expect(state.quizzes[0].totalQuestions).toBe(1);
    });

    it("should delete a quiz", () => {
      const store = useStudyStore.getState();
      const quizId = store.createQuiz("Test Quiz", []);
      
      expect(useStudyStore.getState().quizzes).toHaveLength(1);
      
      store.deleteQuiz(quizId);
      
      expect(useStudyStore.getState().quizzes).toHaveLength(0);
    });

    it("should start a quiz", () => {
      const store = useStudyStore.getState();
      const quizId = store.createQuiz("Test Quiz", [
        {
          id: "q1",
          type: "multiple-choice",
          question: "What is 2+2?",
          correctAnswer: "4",
        },
      ]);

      store.startQuiz(quizId, 300);

      const state = useStudyStore.getState();
      expect(state.isTakingQuiz).toBe(true);
      expect(state.currentQuizId).toBe(quizId);
      expect(state.currentQuestionIndex).toBe(0);
      expect(state.quizTimeRemaining).toBe(300);
    });

    it("should answer a question correctly", () => {
      const store = useStudyStore.getState();
      const quizId = store.createQuiz("Test Quiz", [
        {
          id: "q1",
          type: "multiple-choice",
          question: "What is 2+2?",
          correctAnswer: "4",
        },
      ]);
      store.startQuiz(quizId);

      const questionId = useStudyStore.getState().quizzes[0].questions[0].id;
      
      store.answerQuestion(questionId, "4");

      const state = useStudyStore.getState();
      expect(state.quizzes[0].questions[0].userAnswer).toBe("4");
      expect(state.quizzes[0].questions[0].isCorrect).toBe(true);
    });

    it("should answer a question incorrectly", () => {
      const store = useStudyStore.getState();
      const quizId = store.createQuiz("Test Quiz", [
        {
          id: "q1",
          type: "multiple-choice",
          question: "What is 2+2?",
          correctAnswer: "4",
        },
      ]);
      store.startQuiz(quizId);

      const questionId = useStudyStore.getState().quizzes[0].questions[0].id;
      
      store.answerQuestion(questionId, "5");

      const state = useStudyStore.getState();
      expect(state.quizzes[0].questions[0].userAnswer).toBe("5");
      expect(state.quizzes[0].questions[0].isCorrect).toBe(false);
    });

    it("should reset quiz answers", () => {
      const store = useStudyStore.getState();
      const quizId = store.createQuiz("Test Quiz", [
        {
          id: "q1",
          type: "multiple-choice",
          question: "What is 2+2?",
          correctAnswer: "4",
        },
      ]);
      store.startQuiz(quizId);

      const questionId = useStudyStore.getState().quizzes[0].questions[0].id;
      store.answerQuestion(questionId, "4");
      store.endQuiz();

      // Verify answers are recorded
      expect(useStudyStore.getState().quizzes[0].questions[0].userAnswer).toBe("4");
      expect(useStudyStore.getState().quizzes[0].score).toBe(100);
      
      // Reset the quiz
      store.resetQuizAnswers(quizId);

      const state = useStudyStore.getState();
      expect(state.quizzes[0].questions[0].userAnswer).toBeUndefined();
      expect(state.quizzes[0].questions[0].isCorrect).toBeUndefined();
      expect(state.quizzes[0].score).toBeUndefined();
      expect(state.quizzes[0].completedAt).toBeUndefined();
    });

    it("should end a quiz and calculate score", () => {
      const store = useStudyStore.getState();
      const quizId = store.createQuiz("Test Quiz", [
        { id: "q1", type: "multiple-choice", question: "Q1", correctAnswer: "A" },
        { id: "q2", type: "multiple-choice", question: "Q2", correctAnswer: "B" },
      ]);
      store.startQuiz(quizId);

      // Answer one correctly, one incorrectly
      store.answerQuestion(useStudyStore.getState().quizzes[0].questions[0].id, "A");
      store.answerQuestion(useStudyStore.getState().quizzes[0].questions[1].id, "C");
      
      store.endQuiz();

      const state = useStudyStore.getState();
      expect(state.isTakingQuiz).toBe(false);
      expect(state.quizzes[0].score).toBe(50); // 1 out of 2 = 50%
      expect(state.quizzes[0].completedAt).toBeDefined();
    });

    it("should navigate between questions", () => {
      const store = useStudyStore.getState();
      const quizId = store.createQuiz("Test Quiz", [
        { id: "q1", type: "multiple-choice", question: "Q1", correctAnswer: "A" },
        { id: "q2", type: "multiple-choice", question: "Q2", correctAnswer: "B" },
        { id: "q3", type: "multiple-choice", question: "Q3", correctAnswer: "C" },
      ]);
      store.startQuiz(quizId);

      expect(useStudyStore.getState().currentQuestionIndex).toBe(0);
      
      store.nextQuestion();
      expect(useStudyStore.getState().currentQuestionIndex).toBe(1);
      
      store.nextQuestion();
      expect(useStudyStore.getState().currentQuestionIndex).toBe(2);
      
      store.previousQuestion();
      expect(useStudyStore.getState().currentQuestionIndex).toBe(1);
      
      store.previousQuestion();
      expect(useStudyStore.getState().currentQuestionIndex).toBe(0);
      
      // Should not go below 0
      store.previousQuestion();
      expect(useStudyStore.getState().currentQuestionIndex).toBe(0);
    });
  });

  describe("Daily Stats", () => {
    it("should update daily stats", () => {
      const store = useStudyStore.getState();
      
      store.updateDailyStats({ flashcardsReviewed: 5, quizzesTaken: 1 });

      const todayStats = store.getTodayStats();
      expect(todayStats.flashcardsReviewed).toBe(5);
      expect(todayStats.quizzesTaken).toBe(1);
    });

    it("should accumulate daily stats", () => {
      const store = useStudyStore.getState();
      
      store.updateDailyStats({ flashcardsReviewed: 5 });
      store.updateDailyStats({ flashcardsReviewed: 3 });

      const todayStats = useStudyStore.getState().getTodayStats();
      expect(todayStats.flashcardsReviewed).toBe(8);
    });

    it("should get weekly stats", () => {
      const store = useStudyStore.getState();
      
      const weeklyStats = store.getWeeklyStats();
      
      expect(weeklyStats).toHaveLength(7);
      // Each day should have default values
      weeklyStats.forEach((day) => {
        expect(day.flashcardsReviewed).toBe(0);
        expect(day.quizzesTaken).toBe(0);
      });
    });
  });

  describe("Search History", () => {
    it("should add recent searches", () => {
      const store = useStudyStore.getState();
      
      store.addRecentSearch("physics equations");
      store.addRecentSearch("biology terms");

      const state = useStudyStore.getState();
      expect(state.recentSearches).toHaveLength(2);
      expect(state.recentSearches[0]).toBe("biology terms"); // Most recent first
    });

    it("should not duplicate recent searches", () => {
      const store = useStudyStore.getState();
      
      store.addRecentSearch("physics");
      store.addRecentSearch("biology");
      store.addRecentSearch("physics"); // Duplicate

      const state = useStudyStore.getState();
      expect(state.recentSearches).toHaveLength(2);
      expect(state.recentSearches[0]).toBe("physics"); // Moved to top
    });

    it("should limit recent searches to 10", () => {
      const store = useStudyStore.getState();
      
      for (let i = 0; i < 15; i++) {
        store.addRecentSearch(`search ${i}`);
      }

      const state = useStudyStore.getState();
      expect(state.recentSearches).toHaveLength(10);
    });

    it("should clear recent searches", () => {
      const store = useStudyStore.getState();
      
      store.addRecentSearch("test search");
      expect(useStudyStore.getState().recentSearches).toHaveLength(1);
      
      store.clearRecentSearches();
      expect(useStudyStore.getState().recentSearches).toHaveLength(0);
    });
  });

  describe("Computed Getters", () => {
    it("should calculate mastered cards count", () => {
      const store = useStudyStore.getState();
      const deckId = store.createDeck("Test Deck", [
        { question: "Q1", answer: "A1", difficulty: "medium" },
        { question: "Q2", answer: "A2", difficulty: "medium" },
      ]);

      // Initially no cards are mastered
      expect(store.getMasteredCardsCount()).toBe(0);

      // Manually set a card's interval to 21+ days (mastered threshold)
      const cardId = useStudyStore.getState().decks[0].cards[0].id;
      store.updateCard(deckId, cardId, { interval: 25 });

      expect(useStudyStore.getState().getMasteredCardsCount()).toBe(1);
    });

    it("should calculate average quiz score", () => {
      const store = useStudyStore.getState();
      
      // Create and complete two quizzes
      const quiz1Id = store.createQuiz("Quiz 1", [
        { id: "q1", type: "multiple-choice", question: "Q1", correctAnswer: "A" },
      ]);
      store.startQuiz(quiz1Id);
      store.answerQuestion(useStudyStore.getState().quizzes[0].questions[0].id, "A");
      store.endQuiz(); // 100%

      const quiz2Id = store.createQuiz("Quiz 2", [
        { id: "q1", type: "multiple-choice", question: "Q1", correctAnswer: "A" },
      ]);
      store.startQuiz(quiz2Id);
      store.answerQuestion(useStudyStore.getState().quizzes[1].questions[0].id, "B");
      store.endQuiz(); // 0%

      const avgScore = useStudyStore.getState().getAverageQuizScore();
      expect(avgScore).toBe(50); // (100 + 0) / 2 = 50
    });

    it("should return 0 for average quiz score with no completed quizzes", () => {
      const store = useStudyStore.getState();
      
      expect(store.getAverageQuizScore()).toBe(0);
    });
  });
});
