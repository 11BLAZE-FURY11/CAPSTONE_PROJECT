"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useStudyStore, type Quiz, type QuizQuestion } from "@/lib/study-store";
import { generateQuiz as generateQuizApi } from "@/lib/api";
import type { SourcesResponse } from "@/lib/types";
import {
  CheckCircle2Icon,
  ClockIcon,
  Loader2Icon,
  RotateCcwIcon,
  ScrollTextIcon,
  SparklesIcon,
  Trash2Icon,
  XCircleIcon,
  XIcon,
} from "lucide-react";

interface QuizTabProps {
  sources: SourcesResponse | null;
}

/**
 * Quiz Tab Component
 * 
 * Allows users to:
 * - Generate quizzes from documents using AI
 * - Take quizzes with multiple question types
 * - Review quiz results and track scores
 */
export default function QuizTab({ sources }: QuizTabProps) {
  const {
    quizzes,
    currentQuizId,
    currentQuestionIndex,
    isTakingQuiz,
    quizTimeRemaining,
    createQuiz,
    deleteQuiz,
    startQuiz,
    endQuiz,
    resetQuizAnswers,
    answerQuestion,
    nextQuestion,
    previousQuestion,
  } = useStudyStore();

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateSource, setGenerateSource] = useState<string>("all");
  const [generateCount, setGenerateCount] = useState("10");
  const [questionTypes, setQuestionTypes] = useState({
    multipleChoice: true,
    trueFalse: true,
    fillBlank: true,
  });
  const [timeLimit, setTimeLimit] = useState<string>("none");

  // Quiz taking state
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [isReviewMode, setIsReviewMode] = useState(false);
  const [timer, setTimer] = useState<number | null>(null);

  // Delete state
  const [deletingQuizId, setDeletingQuizId] = useState<string | null>(null);

  // Get current quiz
  const currentQuiz = currentQuizId ? quizzes.find((q) => q.id === currentQuizId) : null;
  const currentQuestion = currentQuiz?.questions[currentQuestionIndex];

  // Timer effect
  useEffect(() => {
    if (isTakingQuiz && quizTimeRemaining && quizTimeRemaining > 0) {
      setTimer(quizTimeRemaining);
      const interval = setInterval(() => {
        setTimer((prev) => {
          if (prev && prev > 0) {
            return prev - 1;
          }
          clearInterval(interval);
          endQuiz();
          return 0;
        });
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isTakingQuiz, quizTimeRemaining, endQuiz]);

  // Format time
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  // Generate quiz
  const handleGenerate = async () => {
    setIsGenerating(true);

    try {
      const types: ("multiple_choice" | "true_false" | "fill_blank")[] = [];
      if (questionTypes.multipleChoice) types.push("multiple_choice");
      if (questionTypes.trueFalse) types.push("true_false");
      if (questionTypes.fillBlank) types.push("fill_blank");

      const response = await generateQuizApi({
        source: generateSource !== "all" ? generateSource : undefined,
        questionCount: parseInt(generateCount, 10),
        questionTypes: types,
        timeLimit: timeLimit !== "none" ? parseInt(timeLimit) * 60 : undefined,
      });

      if (response.questions.length > 0) {
        // Map API response to store format
        const questions: QuizQuestion[] = response.questions.map((q) => ({
          id: q.id,
          type: q.type === "multiple_choice" 
            ? "multiple-choice" 
            : q.type === "true_false" 
              ? "true-false" 
              : "fill-blank",
          question: q.question,
          options: q.options || undefined,
          correctAnswer: q.correct_answer,
          explanation: q.explanation,
          source: q.source || (generateSource !== "all" ? generateSource : undefined),
        }));

        const quizId = createQuiz(
          response.title,
          questions,
          generateSource !== "all" ? [generateSource] : []
        );
        
        // Start the quiz immediately
        const timeLimitSeconds = timeLimit !== "none" ? parseInt(timeLimit) * 60 : undefined;
        startQuiz(quizId, timeLimitSeconds);
        setSelectedAnswer(null);
        setShowExplanation(false);
        setIsReviewMode(false);
      } else {
        throw new Error("No questions could be generated");
      }
    } catch (error) {
      console.error("Generation error:", error);
      alert("Failed to generate quiz. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  // Handle answer selection
  const handleSelectAnswer = (answer: string) => {
    setSelectedAnswer(answer);
  };

  // Submit answer
  const handleSubmitAnswer = () => {
    if (currentQuestion && selectedAnswer) {
      answerQuestion(currentQuestion.id, selectedAnswer);
      setShowExplanation(true);
    }
  };

  // Go to next question
  const handleNext = () => {
    if (currentQuiz && currentQuestionIndex < currentQuiz.questions.length - 1) {
      nextQuestion();
      setSelectedAnswer(null);
      setShowExplanation(false);
    } else {
      endQuiz();
    }
  };

  // Start a saved quiz (or retake)
  const handleStartQuiz = (quizId: string, isRetake: boolean = false) => {
    // Reset answers if this is a retake
    if (isRetake) {
      resetQuizAnswers(quizId);
    }
    const timeLimitSeconds = timeLimit !== "none" ? parseInt(timeLimit) * 60 : undefined;
    startQuiz(quizId, timeLimitSeconds);
    setSelectedAnswer(null);
    setShowExplanation(false);
    setIsReviewMode(false);
  };

  // Review a completed quiz
  const handleReviewQuiz = (quizId: string) => {
    startQuiz(quizId);
    setIsReviewMode(true);
  };

  // Delete quiz
  const handleDeleteQuiz = () => {
    if (deletingQuizId) {
      deleteQuiz(deletingQuizId);
      setDeletingQuizId(null);
    }
  };

  // Get score emoji
  const getScoreEmoji = (score: number) => {
    if (score >= 90) return "🏆";
    if (score >= 80) return "⭐";
    if (score >= 70) return "👍";
    if (score >= 60) return "📚";
    return "💪";
  };

  // Render quiz taking mode
  if (isTakingQuiz && currentQuiz && currentQuestion) {
    const progress = ((currentQuestionIndex + 1) / currentQuiz.questions.length) * 100;
    const hasAnswered = currentQuestion.userAnswer !== undefined;
    const isCorrect = currentQuestion.isCorrect;

    return (
      <div className="flex h-full flex-col">
        {/* Quiz Header */}
        <div className="border-b bg-background p-4">
          <div className="mx-auto max-w-2xl">
            <div className="flex items-center justify-between mb-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={endQuiz}
                className="gap-1"
              >
                <XIcon className="h-4 w-4" />
                {isReviewMode ? "Close Review" : "End Quiz"}
              </Button>
              <div className="flex items-center gap-4">
                {timer !== null && (
                  <span className="flex items-center gap-1 text-sm font-medium">
                    <ClockIcon className="h-4 w-4" />
                    {formatTime(timer)}
                  </span>
                )}
                <span className="text-sm text-muted-foreground">
                  Question {currentQuestionIndex + 1} of {currentQuiz.questions.length}
                </span>
              </div>
            </div>
            <Progress value={progress} className="h-2" />
          </div>
        </div>

        {/* Question Content */}
        <ScrollArea className="flex-1">
          <div className="mx-auto max-w-2xl p-4">
            {/* Question Type Badge */}
            <Badge variant="outline" className="mb-4">
              {currentQuestion.type === "multiple-choice" && "Multiple Choice"}
              {currentQuestion.type === "true-false" && "True / False"}
              {currentQuestion.type === "fill-blank" && "Fill in the Blank"}
            </Badge>

            {/* Question */}
            <h2 className="text-xl font-medium mb-6">{currentQuestion.question}</h2>

            {/* Answer Options */}
            {currentQuestion.type === "multiple-choice" && currentQuestion.options && (
              <div className="space-y-3">
                {currentQuestion.options.map((option, index) => {
                  const letter = String.fromCharCode(65 + index);
                  const isSelected = selectedAnswer === option;
                  const isCorrectOption = option === currentQuestion.correctAnswer;
                  const showResult = hasAnswered || isReviewMode;

                  return (
                    <button
                      key={index}
                      onClick={() => !hasAnswered && !isReviewMode && handleSelectAnswer(option)}
                      disabled={hasAnswered || isReviewMode}
                      className={`w-full text-left p-4 rounded-lg border transition-colors ${
                        showResult
                          ? isCorrectOption
                            ? "border-green-500 bg-green-500/10"
                            : isSelected
                              ? "border-red-500 bg-red-500/10"
                              : "border-muted"
                          : isSelected
                            ? "border-primary bg-primary/10"
                            : "border-muted hover:border-muted-foreground"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-full border ${
                            showResult
                              ? isCorrectOption
                                ? "border-green-500 bg-green-500 text-white"
                                : isSelected
                                  ? "border-red-500 bg-red-500 text-white"
                                  : "border-muted"
                              : isSelected
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-muted"
                          }`}
                        >
                          {showResult && isCorrectOption ? (
                            <CheckCircle2Icon className="h-4 w-4" />
                          ) : showResult && isSelected && !isCorrectOption ? (
                            <XCircleIcon className="h-4 w-4" />
                          ) : (
                            letter
                          )}
                        </span>
                        <span>{option}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* True/False Options */}
            {currentQuestion.type === "true-false" && (
              <div className="flex gap-4 justify-center">
                {["True", "False"].map((option) => {
                  const isSelected = selectedAnswer === option;
                  const isCorrectOption = option === currentQuestion.correctAnswer;
                  const showResult = hasAnswered || isReviewMode;

                  return (
                    <button
                      key={option}
                      onClick={() => !hasAnswered && !isReviewMode && handleSelectAnswer(option)}
                      disabled={hasAnswered || isReviewMode}
                      className={`flex-1 max-w-[150px] p-6 rounded-lg border transition-colors ${
                        showResult
                          ? isCorrectOption
                            ? "border-green-500 bg-green-500/10"
                            : isSelected
                              ? "border-red-500 bg-red-500/10"
                              : "border-muted"
                          : isSelected
                            ? "border-primary bg-primary/10"
                            : "border-muted hover:border-muted-foreground"
                      }`}
                    >
                      <div className="text-center">
                        <span className="text-2xl mb-2 block">
                          {option === "True" ? "✓" : "✗"}
                        </span>
                        <span className="font-medium">{option}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Fill in the Blank */}
            {currentQuestion.type === "fill-blank" && (
              <div className="space-y-4">
                <Input
                  value={selectedAnswer || ""}
                  onChange={(e) => handleSelectAnswer(e.target.value)}
                  placeholder="Type your answer..."
                  disabled={hasAnswered || isReviewMode}
                  className="text-lg"
                />
                {(hasAnswered || isReviewMode) && (
                  <div className={`p-3 rounded-lg ${isCorrect ? "bg-green-500/10" : "bg-red-500/10"}`}>
                    <p className="text-sm">
                      <span className="font-medium">Correct answer: </span>
                      {currentQuestion.correctAnswer}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Explanation */}
            {(showExplanation || isReviewMode) && currentQuestion.explanation && (
              <Card className="mt-6 bg-muted/50">
                <CardContent className="pt-4">
                  <div className="flex items-start gap-2">
                    <span className="text-lg">{isCorrect ? "✅" : "❌"}</span>
                    <div>
                      <p className="font-medium mb-1">
                        {isCorrect ? "Correct!" : "Incorrect"}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {currentQuestion.explanation}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Action Buttons */}
            <div className="flex justify-between mt-8">
              <Button
                variant="outline"
                onClick={previousQuestion}
                disabled={currentQuestionIndex === 0}
              >
                Previous
              </Button>

              {!hasAnswered && !isReviewMode ? (
                <Button
                  onClick={handleSubmitAnswer}
                  disabled={!selectedAnswer}
                >
                  Submit Answer
                </Button>
              ) : (
                <Button onClick={handleNext}>
                  {currentQuestionIndex === currentQuiz.questions.length - 1
                    ? "Finish Quiz"
                    : "Next Question"}
                </Button>
              )}
            </div>
          </div>
        </ScrollArea>
      </div>
    );
  }

  // Show quiz results
  if (currentQuiz && currentQuiz.completedAt && !isTakingQuiz) {
    const score = currentQuiz.score ?? 0;
    const correctCount = currentQuiz.questions.filter((q) => q.isCorrect).length;

    return (
      <div className="flex h-full flex-col items-center justify-center p-4">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <div className="text-4xl mb-2">{getScoreEmoji(score)}</div>
            <CardTitle>Quiz Complete!</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="text-5xl font-bold">
              {correctCount} / {currentQuiz.totalQuestions}
            </div>
            <div className="text-2xl text-muted-foreground">{score}%</div>
            
            <Progress value={score} className="h-3" />

            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <div className="text-2xl font-semibold text-green-500">{correctCount}</div>
                <div className="text-xs text-muted-foreground">Correct</div>
              </div>
              <div>
                <div className="text-2xl font-semibold text-red-500">
                  {currentQuiz.totalQuestions - correctCount}
                </div>
                <div className="text-xs text-muted-foreground">Incorrect</div>
              </div>
              <div>
                <div className="text-2xl font-semibold">{currentQuiz.totalQuestions}</div>
                <div className="text-xs text-muted-foreground">Total</div>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => handleReviewQuiz(currentQuiz.id)}
                className="flex-1"
              >
                Review Answers
              </Button>
              <Button
                onClick={() => {
                  // Reset and retake
                  handleStartQuiz(currentQuiz.id, true);
                }}
                className="flex-1"
              >
                <RotateCcwIcon className="h-4 w-4 mr-2" />
                Retake
              </Button>
            </div>

            <Button
              variant="ghost"
              onClick={() => useStudyStore.setState({ currentQuizId: null })}
              className="w-full"
            >
              Back to Quizzes
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Main quiz list view
  return (
    <div className="flex h-full flex-col">
      <ScrollArea className="flex-1">
        <div className="mx-auto max-w-4xl p-4 space-y-6">
          {/* Generate Section */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <SparklesIcon className="h-5 w-5" />
                Generate New Quiz
              </CardTitle>
              <CardDescription>
                Create a quiz automatically from your documents using AI
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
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
                  <label className="text-sm font-medium">Questions</label>
                  <Select value={generateCount} onValueChange={setGenerateCount}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="5">5 questions</SelectItem>
                      <SelectItem value="10">10 questions</SelectItem>
                      <SelectItem value="15">15 questions</SelectItem>
                      <SelectItem value="20">20 questions</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Question Types</label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={questionTypes.multipleChoice ? "default" : "outline"}
                    size="sm"
                    onClick={() =>
                      setQuestionTypes((prev) => ({
                        ...prev,
                        multipleChoice: !prev.multipleChoice,
                      }))
                    }
                  >
                    Multiple Choice
                  </Button>
                  <Button
                    variant={questionTypes.trueFalse ? "default" : "outline"}
                    size="sm"
                    onClick={() =>
                      setQuestionTypes((prev) => ({
                        ...prev,
                        trueFalse: !prev.trueFalse,
                      }))
                    }
                  >
                    True/False
                  </Button>
                  <Button
                    variant={questionTypes.fillBlank ? "default" : "outline"}
                    size="sm"
                    onClick={() =>
                      setQuestionTypes((prev) => ({
                        ...prev,
                        fillBlank: !prev.fillBlank,
                      }))
                    }
                  >
                    Fill in Blank
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Time Limit</label>
                <Select value={timeLimit} onValueChange={setTimeLimit}>
                  <SelectTrigger className="w-full sm:w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No Limit</SelectItem>
                    <SelectItem value="5">5 minutes</SelectItem>
                    <SelectItem value="10">10 minutes</SelectItem>
                    <SelectItem value="15">15 minutes</SelectItem>
                    <SelectItem value="30">30 minutes</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Button
                onClick={handleGenerate}
                disabled={
                  isGenerating ||
                  !sources?.count ||
                  (!questionTypes.multipleChoice && !questionTypes.trueFalse && !questionTypes.fillBlank)
                }
                className="w-full gap-2"
              >
                {isGenerating ? (
                  <>
                    <Loader2Icon className="h-4 w-4 animate-spin" />
                    Generating Quiz...
                  </>
                ) : (
                  <>
                    <SparklesIcon className="h-4 w-4" />
                    Generate Quiz
                  </>
                )}
              </Button>

              {!sources?.count && (
                <p className="text-sm text-muted-foreground text-center">
                  Upload documents first to generate quizzes
                </p>
              )}
            </CardContent>
          </Card>

          {/* Recent Quizzes */}
          <div>
            <h2 className="text-lg font-semibold mb-4">Recent Quizzes</h2>

            {quizzes.length === 0 ? (
              <Card className="p-8 text-center">
                <div className="flex flex-col items-center gap-3">
                  <ScrollTextIcon className="h-12 w-12 text-muted-foreground/50" />
                  <div>
                    <p className="font-medium">No quizzes yet</p>
                    <p className="text-sm text-muted-foreground">
                      Generate a quiz from your documents to get started
                    </p>
                  </div>
                </div>
              </Card>
            ) : (
              <div className="space-y-3">
                {quizzes.map((quiz) => (
                  <Card key={quiz.id} className="group">
                    <CardContent className="flex items-center justify-between p-4">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-medium truncate">{quiz.title}</h3>
                        <div className="flex items-center gap-3 text-sm text-muted-foreground mt-1">
                          <span>
                            {new Date(quiz.createdAt).toLocaleDateString()}
                          </span>
                          <span>•</span>
                          <span>{quiz.totalQuestions} questions</span>
                          {quiz.score !== undefined && (
                            <>
                              <span>•</span>
                              <span className="flex items-center gap-1">
                                {getScoreEmoji(quiz.score)} {quiz.score}%
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {quiz.completedAt ? (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleReviewQuiz(quiz.id)}
                            >
                              Review
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => handleStartQuiz(quiz.id, true)}
                            >
                              <RotateCcwIcon className="h-4 w-4 mr-1" />
                              Retake
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => handleStartQuiz(quiz.id, false)}
                          >
                            Start Quiz
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeletingQuizId(quiz.id)}
                          className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2Icon className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      </ScrollArea>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deletingQuizId} onOpenChange={() => setDeletingQuizId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Quiz</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this quiz? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteQuiz}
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
