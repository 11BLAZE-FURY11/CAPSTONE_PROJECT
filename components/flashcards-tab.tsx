"use client";

import { useState, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useStudyStore, type Flashcard, type FlashcardDeck } from "@/lib/study-store";
import { generateFlashcards } from "@/lib/api";
import type { SourcesResponse } from "@/lib/types";
import {
  ArrowLeftIcon,
  BookOpenIcon,
  CheckIcon,
  EditIcon,
  Loader2Icon,
  PlusIcon,
  RotateCcwIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";

interface FlashcardsTabProps {
  sources: SourcesResponse | null;
}

type StudyRating = "again" | "hard" | "good" | "easy";

/**
 * Flashcards Tab Component
 * 
 * Allows users to:
 * - Generate flashcards from documents using AI
 * - Create, edit, and delete flashcard decks
 * - Study flashcards with spaced repetition
 */
export default function FlashcardsTab({ sources }: FlashcardsTabProps) {
  const {
    decks,
    currentDeckId,
    currentCardIndex,
    isStudyingFlashcards,
    createDeck,
    deleteDeck,
    addCardToDeck,
    updateCard,
    deleteCard,
    startFlashcardStudy,
    endFlashcardStudy,
    reviewCard,
    nextCard,
    getDueCards,
  } = useStudyStore();

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateSource, setGenerateSource] = useState<string>("all");
  const [generateCount, setGenerateCount] = useState("10");
  const [generateDifficulty, setGenerateDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [generatedCards, setGeneratedCards] = useState<Partial<Flashcard>[]>([]);
  const [showGenerateReview, setShowGenerateReview] = useState(false);
  const [deckName, setDeckName] = useState("");

  // Study state
  const [isFlipped, setIsFlipped] = useState(false);
  const [showRating, setShowRating] = useState(false);

  // Edit state
  const [editingCard, setEditingCard] = useState<{ deckId: string; card: Flashcard } | null>(null);
  const [editQuestion, setEditQuestion] = useState("");
  const [editAnswer, setEditAnswer] = useState("");

  // Delete state
  const [deletingDeckId, setDeletingDeckId] = useState<string | null>(null);

  // Get current deck and cards
  const currentDeck = currentDeckId ? decks.find((d) => d.id === currentDeckId) : null;
  const dueCards = currentDeckId ? getDueCards(currentDeckId) : [];
  const currentCard = dueCards[currentCardIndex];

  // Generate flashcards from documents
  const handleGenerate = async () => {
    setIsGenerating(true);
    
    try {
      const response = await generateFlashcards({
        source: generateSource !== "all" ? generateSource : undefined,
        count: parseInt(generateCount, 10),
        difficulty: generateDifficulty,
      });

      if (response.flashcards.length > 0) {
        const cards: Partial<Flashcard>[] = response.flashcards.map((fc) => ({
          question: fc.question,
          answer: fc.answer,
          difficulty: generateDifficulty,
          source: fc.source || (generateSource !== "all" ? generateSource : undefined),
        }));
        
        setGeneratedCards(cards);
        setDeckName(`${generateSource !== "all" ? generateSource.split("/").pop() : "Study"} Flashcards`);
        setShowGenerateReview(true);
      } else {
        throw new Error("No flashcards could be generated");
      }
    } catch (error) {
      console.error("Generation error:", error);
      alert("Failed to generate flashcards. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  // Save generated cards as a new deck
  const handleSaveGeneratedCards = () => {
    if (generatedCards.length === 0 || !deckName.trim()) return;

    const cards = generatedCards.map((card) => ({
      question: card.question || "",
      answer: card.answer || "",
      difficulty: card.difficulty || "medium",
      source: card.source,
    })) as Omit<Flashcard, "id" | "nextReview" | "interval" | "easeFactor" | "reviewCount">[];

    createDeck(
      deckName.trim(),
      cards as any,
      generateSource !== "all" ? [generateSource] : []
    );

    setShowGenerateReview(false);
    setGeneratedCards([]);
    setDeckName("");
  };

  // Remove a generated card before saving
  const removeGeneratedCard = (index: number) => {
    setGeneratedCards((prev) => prev.filter((_, i) => i !== index));
  };

  // Start studying
  const handleStartStudy = (deckId: string) => {
    startFlashcardStudy(deckId);
    setIsFlipped(false);
    setShowRating(false);
  };

  // Flip card
  const handleFlip = () => {
    setIsFlipped(true);
    setShowRating(true);
  };

  // Rate card and move to next
  const handleRate = (rating: StudyRating) => {
    if (currentCard) {
      reviewCard(currentCard.id, rating);
      setIsFlipped(false);
      setShowRating(false);
      
      // Check if there are more cards
      if (currentCardIndex < dueCards.length - 1) {
        nextCard();
      } else {
        endFlashcardStudy();
      }
    }
  };

  // Edit card
  const handleEditCard = (deckId: string, card: Flashcard) => {
    setEditingCard({ deckId, card });
    setEditQuestion(card.question);
    setEditAnswer(card.answer);
  };

  const handleSaveEdit = () => {
    if (editingCard && editQuestion.trim() && editAnswer.trim()) {
      updateCard(editingCard.deckId, editingCard.card.id, {
        question: editQuestion.trim(),
        answer: editAnswer.trim(),
      });
      setEditingCard(null);
    }
  };

  // Delete deck
  const handleDeleteDeck = () => {
    if (deletingDeckId) {
      deleteDeck(deletingDeckId);
      setDeletingDeckId(null);
    }
  };

  // Calculate deck progress
  const getDeckProgress = (deck: FlashcardDeck) => {
    if (deck.cards.length === 0) return 0;
    const mastered = deck.cards.filter((c) => c.interval >= 21).length;
    return Math.round((mastered / deck.cards.length) * 100);
  };

  // Render study mode
  if (isStudyingFlashcards && currentDeck && currentCard) {
    const progress = ((currentCardIndex + 1) / dueCards.length) * 100;

    return (
      <div className="flex h-full flex-col">
        {/* Study Header */}
        <div className="border-b bg-background p-4">
          <div className="mx-auto max-w-2xl">
            <div className="flex items-center justify-between mb-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={endFlashcardStudy}
                className="gap-1"
              >
                <XIcon className="h-4 w-4" />
                End Study
              </Button>
              <span className="text-sm text-muted-foreground">
                Card {currentCardIndex + 1} of {dueCards.length}
              </span>
            </div>
            <Progress value={progress} className="h-2" />
          </div>
        </div>

        {/* Card */}
        <div className="flex flex-1 items-center justify-center p-4">
          <div className="w-full max-w-2xl">
            <div
              className={`relative min-h-[300px] cursor-pointer perspective-1000 ${
                isFlipped ? "[transform-style:preserve-3d]" : ""
              }`}
              onClick={!isFlipped ? handleFlip : undefined}
            >
              <Card
                className={`min-h-[300px] transition-all duration-400 ${
                  isFlipped ? "bg-primary/5" : ""
                }`}
              >
                <CardContent className="flex min-h-[300px] flex-col items-center justify-center p-8 text-center">
                  {!isFlipped ? (
                    <>
                      <p className="text-lg font-medium mb-4">
                        {currentCard.question}
                      </p>
                      <p className="text-sm text-muted-foreground mt-auto">
                        👆 Tap to reveal answer
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-muted-foreground mb-2">
                        Answer:
                      </p>
                      <p className="text-lg">{currentCard.answer}</p>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Rating Buttons */}
            {showRating && (
              <div className="mt-6">
                <p className="text-center text-sm text-muted-foreground mb-3">
                  How well did you know this?
                </p>
                <div className="flex justify-center gap-2">
                  <Button
                    variant="outline"
                    onClick={() => handleRate("again")}
                    className="flex-1 max-w-[100px] flex-col h-auto py-3 border-red-500/50 hover:bg-red-500/10"
                  >
                    <span className="text-lg">😫</span>
                    <span className="text-xs">Again</span>
                    <span className="text-[10px] text-muted-foreground">&lt;1 min</span>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleRate("hard")}
                    className="flex-1 max-w-[100px] flex-col h-auto py-3 border-orange-500/50 hover:bg-orange-500/10"
                  >
                    <span className="text-lg">🤔</span>
                    <span className="text-xs">Hard</span>
                    <span className="text-[10px] text-muted-foreground">&lt;10 min</span>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleRate("good")}
                    className="flex-1 max-w-[100px] flex-col h-auto py-3 border-green-500/50 hover:bg-green-500/10"
                  >
                    <span className="text-lg">😊</span>
                    <span className="text-xs">Good</span>
                    <span className="text-[10px] text-muted-foreground">1 day</span>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleRate("easy")}
                    className="flex-1 max-w-[100px] flex-col h-auto py-3 border-blue-500/50 hover:bg-blue-500/10"
                  >
                    <span className="text-lg">🎯</span>
                    <span className="text-xs">Easy</span>
                    <span className="text-[10px] text-muted-foreground">4 days</span>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <ScrollArea className="flex-1">
        <div className="mx-auto max-w-4xl p-4 space-y-6">
          {/* Generate Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <SparklesIcon className="h-5 w-5" />
                Generate Flashcards
              </CardTitle>
              <CardDescription>
                Create flashcards automatically from your documents using AI
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Source</label>
                  <Select value={generateSource} onValueChange={setGenerateSource}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select source" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Documents</SelectItem>
                      {sources?.sources.map((source) => (
                        <SelectItem key={source} value={source}>
                          {source.split("/").pop()}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Count</label>
                  <Select value={generateCount} onValueChange={setGenerateCount}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="5">5 cards</SelectItem>
                      <SelectItem value="10">10 cards</SelectItem>
                      <SelectItem value="15">15 cards</SelectItem>
                      <SelectItem value="20">20 cards</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Difficulty</label>
                  <div className="flex gap-1">
                    {(["easy", "medium", "hard"] as const).map((level) => (
                      <Button
                        key={level}
                        variant={generateDifficulty === level ? "default" : "outline"}
                        size="sm"
                        onClick={() => setGenerateDifficulty(level)}
                        className="flex-1 capitalize"
                      >
                        {level}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>

              <Button
                onClick={handleGenerate}
                disabled={isGenerating || !sources?.count}
                className="w-full gap-2"
              >
                {isGenerating ? (
                  <>
                    <Loader2Icon className="h-4 w-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <SparklesIcon className="h-4 w-4" />
                    Generate Flashcards
                  </>
                )}
              </Button>

              {!sources?.count && (
                <p className="text-sm text-muted-foreground text-center">
                  Upload documents first to generate flashcards
                </p>
              )}
            </CardContent>
          </Card>

          {/* Decks Section */}
          <div>
            <h2 className="text-lg font-semibold mb-4">My Flashcard Decks</h2>
            
            {decks.length === 0 ? (
              <Card className="p-8 text-center">
                <div className="flex flex-col items-center gap-3">
                  <BookOpenIcon className="h-12 w-12 text-muted-foreground/50" />
                  <div>
                    <p className="font-medium">No flashcard decks yet</p>
                    <p className="text-sm text-muted-foreground">
                      Generate flashcards from your documents to get started
                    </p>
                  </div>
                </div>
              </Card>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {decks.map((deck) => {
                  const dueCount = getDueCards(deck.id).length;
                  const progress = getDeckProgress(deck);
                  
                  return (
                    <Card key={deck.id} className="relative group">
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between">
                          <CardTitle className="text-base">{deck.name}</CardTitle>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeletingDeckId(deck.id)}
                            className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <Trash2Icon className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                        <CardDescription>
                          {deck.cards.length} card{deck.cards.length !== 1 ? "s" : ""}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-3">
                          <div className="space-y-1">
                            <div className="flex justify-between text-xs text-muted-foreground">
                              <span>{progress}% mastered</span>
                              <span>{dueCount} due</span>
                            </div>
                            <Progress value={progress} className="h-2" />
                          </div>
                          
                          <Button
                            onClick={() => handleStartStudy(deck.id)}
                            disabled={dueCount === 0}
                            className="w-full"
                            variant={dueCount > 0 ? "default" : "secondary"}
                          >
                            {dueCount > 0 ? "Study Now" : "All Caught Up!"}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </ScrollArea>

      {/* Generate Review Dialog */}
      <Dialog open={showGenerateReview} onOpenChange={setShowGenerateReview}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>Review Generated Flashcards</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4 flex-1 overflow-hidden flex flex-col">
            <Input
              value={deckName}
              onChange={(e) => setDeckName(e.target.value)}
              placeholder="Deck name"
              className="shrink-0"
            />
            
            <ScrollArea className="flex-1 pr-4">
              <div className="space-y-3">
                {generatedCards.map((card, index) => (
                  <Card key={index} className="relative">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeGeneratedCard(index)}
                      className="absolute right-2 top-2 h-6 w-6"
                    >
                      <XIcon className="h-3 w-3" />
                    </Button>
                    <CardContent className="pt-4 pr-10">
                      <div className="space-y-2">
                        <div>
                          <span className="text-xs text-muted-foreground">Q:</span>
                          <p className="text-sm">{card.question}</p>
                        </div>
                        <div>
                          <span className="text-xs text-muted-foreground">A:</span>
                          <p className="text-sm">{card.answer}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </ScrollArea>
          </div>

          <DialogFooter className="shrink-0">
            <Button variant="outline" onClick={() => setShowGenerateReview(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveGeneratedCards}
              disabled={generatedCards.length === 0 || !deckName.trim()}
            >
              Save Deck ({generatedCards.length} cards)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Card Dialog */}
      <Dialog open={!!editingCard} onOpenChange={() => setEditingCard(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Flashcard</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Question (Front)</label>
              <Textarea
                value={editQuestion}
                onChange={(e) => setEditQuestion(e.target.value)}
                placeholder="Enter the question..."
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Answer (Back)</label>
              <Textarea
                value={editAnswer}
                onChange={(e) => setEditAnswer(e.target.value)}
                placeholder="Enter the answer..."
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingCard(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveEdit}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Deck Confirmation */}
      <AlertDialog open={!!deletingDeckId} onOpenChange={() => setDeletingDeckId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Deck</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this flashcard deck? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteDeck}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
