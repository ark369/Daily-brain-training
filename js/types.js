/**
 * Canonical JSDoc Type Contracts for Daily Thinking Studio.
 * Zero runtime overhead — imported purely via JSDoc `import('./types.js').Foo`
 * for IDE/LSP IntelliSense and AI tooling clarity.
 */

/** @typedef {'visualize' | 'compute' | 'analyze' | 'wordcraft'} PillarId */
/** @typedef {'light' | 'medium' | 'heavy'} GameWeight */

/**
 * @typedef {Object} GameMeta
 * @property {string} id
 * @property {string} title
 * @property {PillarId} pillar
 * @property {string} pillarLabel
 * @property {string} shortDesc
 * @property {string} scienceNote
 * @property {boolean} timed
 */

/**
 * @typedef {Object} WorkedStep
 * @property {string} label
 * @property {string} text
 */

/**
 * @typedef {Object} ReflectionOption
 * @property {string} label
 * @property {boolean} good
 * @property {string} reply
 */

/**
 * @typedef {Object} ReflectionBeat
 * @property {string} question
 * @property {ReflectionOption[]} options
 */

/**
 * @typedef {Object} GameRound
 * @property {string} prompt
 * @property {string} strategyTip
 * @property {string} [speakPrompt]
 * @property {string} [kind]
 * @property {string} [subkind]
 * @property {string} [signature] - Required (<= 64 chars) on all standard (non-fact-studio-flow) rounds for reload-safe freshness & follow-up dedup
 * @property {string} [teachBack]
 * @property {WorkedStep[]} [workedSteps]
 * @property {ReflectionBeat} [reflection]
 * @property {boolean} [isIsomorphicFollowUp]
 */

/**
 * @typedef {Object} RoundCompleteMeta
 * @property {number} [quality]
 * @property {string} [subtype]
 * @property {string} [teachBack]
 * @property {ReflectionBeat} [reflection]
 * @property {boolean} [skipReflection]
 * @property {number} [parMoves]
 * @property {number} [actualMoves]
 * @property {boolean} [reveal] - Set true to pause on a concept reveal (rule, root meaning, evidence, 3D fold) instead of auto-advancing
 */

/**
 * @typedef {Object} CustomCompleteResult
 * @property {number} correct
 * @property {number} attempts
 * @property {string} [masteryNote]
 * @property {string} [teachBack]
 * @property {number} [qualityAvg]
 */

/**
 * @typedef {Object} EffectiveSkill
 * @property {number} rating - Continuous skill rating in [1.00, 4.95]
 * @property {1 | 2 | 3 | 4} tier
 * @property {1 | 2 | 3} subStage
 * @property {boolean} isRescue
 * @property {string[]} dueSubtypes
 * @property {number | null} recentMean
 * @property {number} roundsLogged
 * @property {number} seedRating
 */

/**
 * @typedef {Object} RoundCallbacks
 * @property {Profile} profile
 * @property {EffectiveSkill} skill
 * @property {() => void} playClick
 * @property {() => void} playCorrect
 * @property {() => void} playRetry
 * @property {() => void} playSwitch
 * @property {(text: string) => void} speakRule
 * @property {(cleanupFn: () => void) => void} registerCleanup
 * @property {(newPrompt: string, newTip?: string, newSpeak?: string) => void} setPrompt
 * @property {(wasCleanFirstTry: boolean, message: string, meta?: RoundCompleteMeta) => void} onCorrect
 * @property {(message: string, opts?: { skipCooldown?: boolean, forceFollowUp?: boolean }) => void} onRetry
 * @property {() => void} clearFeedback
 * @property {(result: CustomCompleteResult) => void} onCustomComplete
 */

/**
 * @typedef {Object} GameModule
 * @property {GameMeta} meta
 * @property {(tier: number, profile?: Profile | null, skill?: EffectiveSkill | null) => GameRound[]} generateSession
 * @property {(container: HTMLElement, round: GameRound, callbacks: RoundCallbacks) => void} renderRound
 * @property {(container: HTMLElement, round: GameRound) => void} [renderWorkedExample]
 */

/**
 * @typedef {Object} DailyDayProgress
 * @property {string[]} doneGameIds
 * @property {boolean} completed
 * @property {string[]} [mixIds]
 * @property {string[]} [bonusDoneIds]
 */

/**
 * @typedef {Object} Profile
 * @property {string} id
 * @property {string} name
 * @property {string} avatar
 * @property {number} tier
 * @property {Record<string, number>} pillarTiers
 * @property {boolean} readAloud
 * @property {boolean} calmMode
 * @property {boolean} labMode
 * @property {string[]} completedDates
 * @property {Record<string, DailyDayProgress>} dailyProgress
 * @property {Record<string, Object>} gameStats
 * @property {Record<string, Object>} gameMastery
 * @property {Record<string, Object>} gameSkills
 * @property {Record<string, Object>} factHistory
 * @property {Record<string, Object>} wordHistory
 * @property {Record<string, Object>} rootHistory
 * @property {Record<string, string[]>} recentPuzzles
 * @property {Object[]} roundHistory
 * @property {string[]} unlockedBadges
 * @property {number} settingsUpdatedAt
 * @property {number} updatedAt
 */

/**
 * @typedef {Object} AppState
 * @property {number} version
 * @property {boolean} soundEnabled
 * @property {string} theme
 * @property {string} activeProfileId
 * @property {Profile[]} profiles
 */

export {};
