import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Smile,
  Hand,
  Leaf,
  Coffee,
  Plane,
  Sparkles,
  Heart,
  History,
  X,
  Flag,
  Rocket,
} from 'lucide-react';

interface EmojiItem {
  emoji: string;
  name: string;
  category: string;
  keywords: string[];
}

/**
 * Derives a 2-letter lowercase ISO country code from Unicode Regional Indicator Symbols (e.g. 🇮🇳 -> 'in', 🇺🇸 -> 'us').
 * Returns null if the emoji is not a regional indicator pair.
 */
export function getFlagCountryCode(emoji: string): string | null {
  if (!emoji) return null;
  const codePoints = Array.from(emoji).map((c) => c.codePointAt(0) || 0);
  if (
    codePoints.length === 2 &&
    codePoints[0] >= 127462 &&
    codePoints[0] <= 127487 &&
    codePoints[1] >= 127462 &&
    codePoints[1] <= 127487
  ) {
    const first = String.fromCharCode(65 + codePoints[0] - 127462);
    const second = String.fromCharCode(65 + codePoints[1] - 127462);
    return (first + second).toLowerCase();
  }
  return null;
}

const EMOJI_CATEGORIES: { id: string; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'recent', label: 'Recent', icon: History },
  { id: 'smileys', label: 'Smileys & Emotion', icon: Smile },
  { id: 'gestures', label: 'Gestures & People', icon: Hand },
  { id: 'hearts', label: 'Mindful & Hearts', icon: Heart },
  { id: 'nature', label: 'Animals & Nature', icon: Leaf },
  { id: 'space', label: 'Universe & Space', icon: Rocket },
  { id: 'flags', label: 'Country Flags', icon: Flag },
  { id: 'food', label: 'Food & Drink', icon: Coffee },
  { id: 'travel', label: 'Travel & Places', icon: Plane },
  { id: 'activities', label: 'Activities & Objects', icon: Sparkles },
];

const EMOJI_DATABASE: EmojiItem[] = [
  // ==========================================
  // 1. MINDFUL & HEARTS
  // ==========================================
  { emoji: '🤍', name: 'white heart', category: 'hearts', keywords: ['peace', 'pure', 'love', 'calm', 'mindo'] },
  { emoji: '💙', name: 'blue heart', category: 'hearts', keywords: ['blue', 'trust', 'mindo', 'depth', 'love'] },
  { emoji: '🩵', name: 'light blue heart', category: 'hearts', keywords: ['cyan', 'turquoise', 'mindo', 'soft'] },
  { emoji: '💖', name: 'sparkling heart', category: 'hearts', keywords: ['love', 'sparkle', 'shine'] },
  { emoji: '✨', name: 'sparkles', category: 'hearts', keywords: ['magic', 'shine', 'mindful', 'clean', 'star'] },
  { emoji: '🧘', name: 'person meditating', category: 'hearts', keywords: ['meditate', 'zen', 'mindful', 'calm', 'peace', 'breathe'] },
  { emoji: '🕊️', name: 'dove', category: 'hearts', keywords: ['peace', 'freedom', 'calm', 'quiet', 'bird'] },
  { emoji: '🪷', name: 'lotus', category: 'hearts', keywords: ['lotus', 'flower', 'zen', 'pure', 'mindful'] },
  { emoji: '🕯️', name: 'candle', category: 'hearts', keywords: ['light', 'calm', 'focus', 'warmth', 'peace'] },
  { emoji: '❤️', name: 'red heart', category: 'hearts', keywords: ['love', 'heart', 'affection'] },
  { emoji: '❤️‍🔥', name: 'heart on fire', category: 'hearts', keywords: ['passion', 'fire', 'love', 'flame'] },
  { emoji: '💔', name: 'broken heart', category: 'hearts', keywords: ['sad', 'break', 'heartbreak'] },
  { emoji: '💚', name: 'green heart', category: 'hearts', keywords: ['growth', 'nature', 'health'] },
  { emoji: '💜', name: 'purple heart', category: 'hearts', keywords: ['compassion', 'noble'] },
  { emoji: '🧡', name: 'orange heart', category: 'hearts', keywords: ['warmth', 'energy'] },
  { emoji: '💛', name: 'yellow heart', category: 'hearts', keywords: ['friendship', 'joy', 'sun'] },
  { emoji: '🖤', name: 'black heart', category: 'hearts', keywords: ['dark', 'heart', 'deep'] },
  { emoji: '🤎', name: 'brown heart', category: 'hearts', keywords: ['earth', 'grounded'] },
  { emoji: '💗', name: 'growing heart', category: 'hearts', keywords: ['love', 'pulse'] },
  { emoji: '💓', name: 'beating heart', category: 'hearts', keywords: ['heartbeat', 'alive'] },
  { emoji: '💞', name: 'revolving hearts', category: 'hearts', keywords: ['connected', 'dialogue'] },
  { emoji: '💕', name: 'two hearts', category: 'hearts', keywords: ['connection', 'love'] },
  { emoji: '💌', name: 'love letter', category: 'hearts', keywords: ['letter', 'message', 'note'] },
  { emoji: '♾️', name: 'infinity', category: 'hearts', keywords: ['forever', 'boundless', 'endless'] },
  { emoji: '☯️', name: 'yin yang', category: 'hearts', keywords: ['balance', 'harmony', 'zen'] },
  { emoji: '☮️', name: 'peace symbol', category: 'hearts', keywords: ['peace', 'harmony'] },

  // ==========================================
  // 2. SMILEYS & EMOTION
  // ==========================================
  { emoji: '😀', name: 'grinning face', category: 'smileys', keywords: ['happy', 'smile'] },
  { emoji: '😃', name: 'smiling with big eyes', category: 'smileys', keywords: ['happy', 'joy'] },
  { emoji: '😄', name: 'grinning face with smiling eyes', category: 'smileys', keywords: ['happy', 'delight'] },
  { emoji: '😁', name: 'beaming face', category: 'smileys', keywords: ['grin', 'smile'] },
  { emoji: '😆', name: 'laughing face', category: 'smileys', keywords: ['laugh', 'lol'] },
  { emoji: '😅', name: 'sweat smile', category: 'smileys', keywords: ['relief', 'whew'] },
  { emoji: '🤣', name: 'rolling laughing', category: 'smileys', keywords: ['rofl', 'hilarious', 'laugh'] },
  { emoji: '😂', name: 'tears of joy', category: 'smileys', keywords: ['joy', 'crying laughter', 'lol'] },
  { emoji: '🙂', name: 'slightly smiling', category: 'smileys', keywords: ['calm', 'smile', 'gentle'] },
  { emoji: '🙃', name: 'upside-down face', category: 'smileys', keywords: ['silly', 'sarcasm', 'playful'] },
  { emoji: '😉', name: 'winking face', category: 'smileys', keywords: ['wink', 'flirt', 'joke'] },
  { emoji: '😊', name: 'smiling with warm eyes', category: 'smileys', keywords: ['blush', 'kind', 'warm'] },
  { emoji: '😇', name: 'smiling with halo', category: 'smileys', keywords: ['angel', 'innocent', 'pure'] },
  { emoji: '🥰', name: 'smiling with hearts', category: 'smileys', keywords: ['love', 'warmth', 'adore'] },
  { emoji: '😍', name: 'heart eyes', category: 'smileys', keywords: ['love', 'crush', 'gorgeous'] },
  { emoji: '🤩', name: 'star struck', category: 'smileys', keywords: ['wow', 'stars', 'excited'] },
  { emoji: '😘', name: 'blowing kiss', category: 'smileys', keywords: ['kiss', 'love'] },
  { emoji: '😗', name: 'kissing face', category: 'smileys', keywords: ['kiss', 'whistle'] },
  { emoji: '😚', name: 'kissing closed eyes', category: 'smileys', keywords: ['kiss', 'affection'] },
  { emoji: '😙', name: 'kissing smiling eyes', category: 'smileys', keywords: ['kiss', 'gentle'] },
  { emoji: '🥲', name: 'smiling through tear', category: 'smileys', keywords: ['gratitude', 'bittersweet', 'moved'] },
  { emoji: '😋', name: 'delicious face', category: 'smileys', keywords: ['yum', 'tasty', 'playful'] },
  { emoji: '😛', name: 'tongue out', category: 'smileys', keywords: ['silly', 'playful'] },
  { emoji: '😜', name: 'winking tongue', category: 'smileys', keywords: ['crazy', 'playful'] },
  { emoji: '🤪', name: 'zany face', category: 'smileys', keywords: ['wild', 'silly'] },
  { emoji: '😝', name: 'squinting tongue', category: 'smileys', keywords: ['prank', 'joke'] },
  { emoji: '🤗', name: 'hugging face', category: 'smileys', keywords: ['hug', 'open', 'welcome'] },
  { emoji: '🤭', name: 'hand over mouth', category: 'smileys', keywords: ['giggle', 'oops'] },
  { emoji: '🤫', name: 'shushing face', category: 'smileys', keywords: ['quiet', 'silence', 'secret', 'calm'] },
  { emoji: '🤔', name: 'thinking face', category: 'smileys', keywords: ['think', 'reflect', 'wonder', 'mind'] },
  { emoji: '🫡', name: 'saluting face', category: 'smileys', keywords: ['respect', 'aye', 'honor', 'salute'] },
  { emoji: '🤐', name: 'zipper mouth', category: 'smileys', keywords: ['silent', 'quiet'] },
  { emoji: '🤨', name: 'raised eyebrow', category: 'smileys', keywords: ['skeptical', 'curious', 'attitude'] },
  { emoji: '😏', name: 'smirking face', category: 'smileys', keywords: ['smirk', 'attitude', 'sly', 'flirt', 'cool', 'swag'] },
  { emoji: '😎', name: 'cool sunglasses', category: 'smileys', keywords: ['cool', 'chill', 'relaxed', 'attitude', 'swag', 'boss'] },
  { emoji: '🥳', name: 'partying face', category: 'smileys', keywords: ['celebrate', 'party', 'birthday', 'cheer', 'happy'] },
  { emoji: '🫠', name: 'melting face', category: 'smileys', keywords: ['melt', 'hot', 'sarcasm', 'disappear'] },
  { emoji: '🤯', name: 'exploding head', category: 'smileys', keywords: ['mind blown', 'shock', 'wow', 'insane'] },
  { emoji: '🥵', name: 'hot face', category: 'smileys', keywords: ['hot', 'heat', 'sweat', 'summer'] },
  { emoji: '🥶', name: 'cold face', category: 'smileys', keywords: ['cold', 'freezing', 'chill', 'ice'] },
  { emoji: '🤠', name: 'cowboy hat face', category: 'smileys', keywords: ['cowboy', 'country', 'adventure'] },
  { emoji: '🤖', name: 'robot', category: 'smileys', keywords: ['tech', 'future', 'ai', 'bot'] },
  { emoji: '👻', name: 'ghost', category: 'smileys', keywords: ['spooky', 'fun', 'boo'] },
  { emoji: '😈', name: 'smiling face with horns', category: 'smileys', keywords: ['mischief', 'devil', 'playful', 'evil'] },
  { emoji: '😳', name: 'flushed face', category: 'smileys', keywords: ['blush', 'shy', 'shocked'] },
  { emoji: '😠', name: 'angry face', category: 'smileys', keywords: ['angry', 'mad', 'grumpy', 'annoyed', 'furious'] },
  { emoji: '😡', name: 'pouting face', category: 'smileys', keywords: ['angry', 'mad', 'rage', 'attitude', 'furious', 'red'] },
  { emoji: '🤬', name: 'face with symbols on mouth', category: 'smileys', keywords: ['angry', 'mad', 'swear', 'cursing', 'attitude'] },
  { emoji: '😤', name: 'face with steam from nose', category: 'smileys', keywords: ['triumph', 'attitude', 'proud', 'angry', 'huff'] },
  { emoji: '🤡', name: 'clown face', category: 'smileys', keywords: ['clown', 'funny', 'joke', 'silly', 'humor', 'circus'] },
  { emoji: '💀', name: 'skull', category: 'smileys', keywords: ['skull', 'dead', 'funny', 'lol', 'lmao', 'dying'] },
  { emoji: '😮', name: 'face with open mouth', category: 'smileys', keywords: ['wow', 'surprised', 'gasp', 'shocked', 'open mouth'] },
  { emoji: '😢', name: 'crying face', category: 'smileys', keywords: ['crying', 'tear', 'sad', 'sorrow', 'unhappy'] },
  { emoji: '😭', name: 'loudly crying face', category: 'smileys', keywords: ['cry', 'tears', 'sobbing', 'sad', 'heartbroken'] },
  { emoji: '🥺', name: 'pleading face', category: 'smileys', keywords: ['pleading', 'puppy eyes', 'begging', 'cute', 'please'] },
  { emoji: '😌', name: 'relieved face', category: 'smileys', keywords: ['peaceful', 'content', 'zen', 'calm'] },
  { emoji: '😔', name: 'pensive face', category: 'smileys', keywords: ['reflective', 'sad', 'thoughtful'] },
  { emoji: '😪', name: 'sleepy face', category: 'smileys', keywords: ['tired', 'rest'] },
  { emoji: '😴', name: 'sleeping face', category: 'smileys', keywords: ['sleep', 'zzz', 'calm'] },
  { emoji: '🤓', name: 'nerd face', category: 'smileys', keywords: ['geek', 'curious', 'smart', 'funny'] },
  { emoji: '🧐', name: 'monocle face', category: 'smileys', keywords: ['examine', 'investigate', 'curious', 'smart'] },

  // ==========================================
  // 3. GESTURES & PEOPLE
  // ==========================================
  { emoji: '👋', name: 'waving hand', category: 'gestures', keywords: ['hello', 'hi', 'bye', 'welcome'] },
  { emoji: '✋', name: 'raised hand', category: 'gestures', keywords: ['stop', 'high five', 'present'] },
  { emoji: '🖖', name: 'vulcan salute', category: 'gestures', keywords: ['peace', 'live long'] },
  { emoji: '👌', name: 'ok hand', category: 'gestures', keywords: ['ok', 'perfect', 'fine'] },
  { emoji: '🤌', name: 'pinched fingers', category: 'gestures', keywords: ['curious', 'italian', 'expressive'] },
  { emoji: '🤏', name: 'pinching hand', category: 'gestures', keywords: ['tiny', 'little bit'] },
  { emoji: '✌️', name: 'victory hand', category: 'gestures', keywords: ['peace', 'two', 'v'] },
  { emoji: '🤞', name: 'crossed fingers', category: 'gestures', keywords: ['hope', 'wish', 'luck'] },
  { emoji: '🫰', name: 'hand with index and thumb crossed', category: 'gestures', keywords: ['finger heart', 'love', 'kpop'] },
  { emoji: '🤟', name: 'love you gesture', category: 'gestures', keywords: ['ily', 'love', 'sign'] },
  { emoji: '🤘', name: 'rock on', category: 'gestures', keywords: ['rock', 'horns'] },
  { emoji: '🤙', name: 'call me', category: 'gestures', keywords: ['shaka', 'cool', 'call'] },
  { emoji: '👍', name: 'thumbs up', category: 'gestures', keywords: ['agree', 'yes', 'approve', 'like'] },
  { emoji: '👎', name: 'thumbs down', category: 'gestures', keywords: ['disapprove', 'no'] },
  { emoji: '👏', name: 'clapping hands', category: 'gestures', keywords: ['applause', 'bravo', 'congrats'] },
  { emoji: '🙌', name: 'raising hands', category: 'gestures', keywords: ['celebrate', 'praise', 'hooray'] },
  { emoji: '🫶', name: 'heart hands', category: 'gestures', keywords: ['heart', 'love', 'empathy'] },
  { emoji: '👐', name: 'open hands', category: 'gestures', keywords: ['open', 'hug', 'welcome'] },
  { emoji: '🤲', name: 'palms up together', category: 'gestures', keywords: ['prayer', 'humble', 'receive'] },
  { emoji: '🤝', name: 'handshake', category: 'gestures', keywords: ['agreement', 'deal', 'partnership', 'connect'] },
  { emoji: '🙏', name: 'folded hands', category: 'gestures', keywords: ['please', 'thank you', 'namaste', 'gratitude'] },
  { emoji: '✍️', name: 'writing hand', category: 'gestures', keywords: ['write', 'letter', 'compose'] },
  { emoji: '💅', name: 'nail polish', category: 'gestures', keywords: ['nail', 'polish', 'attitude', 'slay', 'sassy', 'queen'] },
  { emoji: '💪', name: 'flexed biceps', category: 'gestures', keywords: ['strength', 'resilience', 'strong', 'muscle'] },
  { emoji: '👊', name: 'fist bump', category: 'gestures', keywords: ['fist', 'punch', 'power', 'solid'] },
  { emoji: '🧠', name: 'brain', category: 'gestures', keywords: ['mind', 'think', 'intellect', 'mindo'] },
  { emoji: '🫀', name: 'anatomical heart', category: 'gestures', keywords: ['heart', 'pulse', 'organ', 'mindo'] },
  { emoji: '👀', name: 'eyes', category: 'gestures', keywords: ['look', 'listen', 'attention', 'see'] },

  // ==========================================
  // 4. ANIMALS & NATURE (Pets, Wild Animals, Birds, Sea, Insects, Reptiles, Flowers & Plants)
  // ==========================================
  // Pets
  { emoji: '🐶', name: 'dog face', category: 'nature', keywords: ['dog', 'puppy', 'pet', 'animal', 'cute'] },
  { emoji: '🐕', name: 'dog', category: 'nature', keywords: ['dog', 'pet', 'canine'] },
  { emoji: '🐩', name: 'poodle', category: 'nature', keywords: ['poodle', 'dog', 'pet'] },
  { emoji: '🐱', name: 'cat face', category: 'nature', keywords: ['cat', 'kitten', 'pet', 'feline', 'cute'] },
  { emoji: '🐈', name: 'cat', category: 'nature', keywords: ['cat', 'pet', 'feline'] },
  { emoji: '🐈‍⬛', name: 'black cat', category: 'nature', keywords: ['black cat', 'cat', 'pet'] },
  { emoji: '🐰', name: 'rabbit face', category: 'nature', keywords: ['rabbit', 'bunny', 'pet', 'cute'] },
  { emoji: '🐇', name: 'rabbit', category: 'nature', keywords: ['rabbit', 'bunny', 'pet'] },
  { emoji: '🐹', name: 'hamster', category: 'nature', keywords: ['hamster', 'pet', 'cute', 'rodent'] },
  { emoji: '🐭', name: 'mouse face', category: 'nature', keywords: ['mouse', 'pet', 'rodent'] },
  { emoji: '🐿️', name: 'chipmunk', category: 'nature', keywords: ['chipmunk', 'squirrel', 'pet'] },
  { emoji: '🦔', name: 'hedgehog', category: 'nature', keywords: ['hedgehog', 'pet', 'cute'] },
  // Wild Animals
  { emoji: '🦁', name: 'lion', category: 'nature', keywords: ['lion', 'king', 'wild', 'safari', 'cat'] },
  { emoji: '🐯', name: 'tiger face', category: 'nature', keywords: ['tiger', 'wild', 'stripes', 'cat'] },
  { emoji: '🐅', name: 'tiger', category: 'nature', keywords: ['tiger', 'wild', 'predator'] },
  { emoji: '🐆', name: 'leopard', category: 'nature', keywords: ['leopard', 'wild', 'spots', 'cat'] },
  { emoji: '🐻', name: 'bear', category: 'nature', keywords: ['bear', 'grizzly', 'wild'] },
  { emoji: '🐻‍❄️', name: 'polar bear', category: 'nature', keywords: ['polar bear', 'white bear', 'arctic', 'snow'] },
  { emoji: '🐼', name: 'panda', category: 'nature', keywords: ['panda', 'calm', 'cute', 'bamboo', 'bear'] },
  { emoji: '🐨', name: 'koala', category: 'nature', keywords: ['koala', 'australia', 'cute'] },
  { emoji: '🐘', name: 'elephant', category: 'nature', keywords: ['elephant', 'safari', 'trunk', 'giant'] },
  { emoji: '🦏', name: 'rhinoceros', category: 'nature', keywords: ['rhino', 'rhinoceros', 'safari'] },
  { emoji: '🦛', name: 'hippopotamus', category: 'nature', keywords: ['hippo', 'hippopotamus', 'safari'] },
  { emoji: '🐒', name: 'monkey', category: 'nature', keywords: ['monkey', 'ape', 'jungle'] },
  { emoji: '🦍', name: 'gorilla', category: 'nature', keywords: ['gorilla', 'ape', 'strong', 'wild'] },
  { emoji: '🐺', name: 'wolf', category: 'nature', keywords: ['wolf', 'howl', 'wild'] },
  { emoji: '🦊', name: 'fox', category: 'nature', keywords: ['fox', 'clever', 'curious', 'wild'] },
  { emoji: '🦌', name: 'deer', category: 'nature', keywords: ['deer', 'antlers', 'forest', 'calm'] },
  { emoji: '🦓', name: 'zebra', category: 'nature', keywords: ['zebra', 'stripes', 'safari', 'wild'] },
  { emoji: '🦒', name: 'giraffe', category: 'nature', keywords: ['giraffe', 'tall', 'safari'] },
  { emoji: '🦘', name: 'kangaroo', category: 'nature', keywords: ['kangaroo', 'australia', 'pouch'] },
  { emoji: '🐪', name: 'camel', category: 'nature', keywords: ['camel', 'desert', 'hump'] },
  { emoji: '🦥', name: 'sloth', category: 'nature', keywords: ['sloth', 'slow', 'calm', 'relax'] },
  { emoji: '🦦', name: 'otter', category: 'nature', keywords: ['otter', 'river', 'playful'] },
  { emoji: '🦇', name: 'bat', category: 'nature', keywords: ['bat', 'night', 'wings'] },
  // Birds
  { emoji: '🦅', name: 'eagle', category: 'nature', keywords: ['eagle', 'bird', 'freedom', 'soar', 'sky'] },
  { emoji: '🕊️', name: 'dove', category: 'nature', keywords: ['dove', 'peace', 'freedom', 'calm', 'bird', 'white'] },
  { emoji: '🦉', name: 'owl', category: 'nature', keywords: ['owl', 'wise', 'wisdom', 'night', 'bird'] },
  { emoji: '🦜', name: 'parrot', category: 'nature', keywords: ['parrot', 'bird', 'colorful', 'tropical'] },
  { emoji: '🦩', name: 'flamingo', category: 'nature', keywords: ['flamingo', 'bird', 'pink', 'tropical'] },
  { emoji: '🐧', name: 'penguin', category: 'nature', keywords: ['penguin', 'bird', 'antarctica', 'ice'] },
  { emoji: '🦆', name: 'duck', category: 'nature', keywords: ['duck', 'bird', 'water', 'quack'] },
  { emoji: '🦢', name: 'swan', category: 'nature', keywords: ['swan', 'grace', 'lake', 'bird', 'pure'] },
  { emoji: '🦚', name: 'peacock', category: 'nature', keywords: ['peacock', 'feathers', 'colorful', 'bird'] },
  { emoji: '🐓', name: 'rooster', category: 'nature', keywords: ['rooster', 'chicken', 'farm', 'morning'] },
  { emoji: '🐥', name: 'front-facing baby chick', category: 'nature', keywords: ['chick', 'yellow', 'baby', 'bird'] },
  { emoji: '🐦', name: 'bird', category: 'nature', keywords: ['bird', 'sky', 'fly'] },
  // Sea Animals
  { emoji: '🐬', name: 'dolphin', category: 'nature', keywords: ['dolphin', 'ocean', 'intelligent', 'playful', 'sea'] },
  { emoji: '🐳', name: 'spouting whale', category: 'nature', keywords: ['whale', 'ocean', 'giant', 'sea'] },
  { emoji: '🐋', name: 'whale', category: 'nature', keywords: ['whale', 'sea', 'ocean'] },
  { emoji: '🦈', name: 'shark', category: 'nature', keywords: ['shark', 'ocean', 'predator', 'sea', 'fin'] },
  { emoji: '🐙', name: 'octopus', category: 'nature', keywords: ['octopus', 'tentacles', 'sea', 'ocean'] },
  { emoji: '🐟', name: 'fish', category: 'nature', keywords: ['fish', 'sea', 'river', 'water', 'swim'] },
  { emoji: '🐠', name: 'tropical fish', category: 'nature', keywords: ['tropical fish', 'coral', 'colorful', 'sea'] },
  { emoji: '🐡', name: 'blowfish', category: 'nature', keywords: ['blowfish', 'ocean', 'pufferfish'] },
  { emoji: '🐢', name: 'turtle', category: 'nature', keywords: ['turtle', 'slow', 'steady', 'mindful', 'patient', 'sea'] },
  { emoji: '🦀', name: 'crab', category: 'nature', keywords: ['crab', 'beach', 'sea'] },
  { emoji: '🦞', name: 'lobster', category: 'nature', keywords: ['lobster', 'sea', 'ocean'] },
  { emoji: '🦐', name: 'shrimp', category: 'nature', keywords: ['shrimp', 'sea', 'prawn'] },
  { emoji: '🦑', name: 'squid', category: 'nature', keywords: ['squid', 'sea', 'ocean'] },
  { emoji: '🪼', name: 'jellyfish', category: 'nature', keywords: ['jellyfish', 'ocean', 'deep sea', 'glow'] },
  { emoji: '🦭', name: 'seal', category: 'nature', keywords: ['seal', 'sea lion', 'ocean', 'arctic'] },
  // Insects
  { emoji: '🦋', name: 'butterfly', category: 'nature', keywords: ['butterfly', 'transformation', 'flutter', 'gentle', 'insect'] },
  { emoji: '🐝', name: 'honeybee', category: 'nature', keywords: ['bee', 'honeybee', 'busy', 'honey', 'flower'] },
  { emoji: '🐞', name: 'lady beetle', category: 'nature', keywords: ['ladybug', 'luck', 'insect', 'red'] },
  { emoji: '🐜', name: 'ant', category: 'nature', keywords: ['ant', 'worker', 'insect', 'tiny'] },
  { emoji: '🐛', name: 'caterpillar', category: 'nature', keywords: ['caterpillar', 'bug', 'insect', 'green'] },
  { emoji: '🪲', name: 'beetle', category: 'nature', keywords: ['beetle', 'bug', 'insect'] },
  { emoji: '🦗', name: 'cricket', category: 'nature', keywords: ['cricket', 'sound', 'insect'] },
  { emoji: '🕷️', name: 'spider', category: 'nature', keywords: ['spider', 'web', 'insect'] },
  { emoji: '🦂', name: 'scorpion', category: 'nature', keywords: ['scorpion', 'desert', 'sting'] },
  { emoji: '🐌', name: 'snail', category: 'nature', keywords: ['snail', 'slow', 'shell', 'calm'] },
  // Reptiles & Amphibians
  { emoji: '🐸', name: 'frog', category: 'nature', keywords: ['frog', 'toad', 'pond', 'green', 'hop'] },
  { emoji: '🦎', name: 'lizard', category: 'nature', keywords: ['lizard', 'reptile', 'gecko'] },
  { emoji: '🐍', name: 'snake', category: 'nature', keywords: ['snake', 'serpent', 'reptile'] },
  { emoji: '🐊', name: 'crocodile', category: 'nature', keywords: ['crocodile', 'alligator', 'reptile', 'river'] },
  { emoji: '🦖', name: 't-rex', category: 'nature', keywords: ['t-rex', 'dinosaur', 'dino', 'jurassic'] },
  { emoji: '🦕', name: 'sauropod', category: 'nature', keywords: ['sauropod', 'dinosaur', 'giant'] },
  // Flowers & Plants
  { emoji: '🪷', name: 'lotus flower', category: 'nature', keywords: ['lotus', 'flower', 'zen', 'pure', 'mindful', 'peace'] },
  { emoji: '🌹', name: 'rose', category: 'nature', keywords: ['rose', 'flower', 'red', 'beauty', 'love'] },
  { emoji: '🌻', name: 'sunflower', category: 'nature', keywords: ['sunflower', 'sun', 'yellow', 'bright', 'flower'] },
  { emoji: '🌷', name: 'tulip', category: 'nature', keywords: ['tulip', 'flower', 'spring', 'petal'] },
  { emoji: '🌸', name: 'cherry blossom', category: 'nature', keywords: ['cherry blossom', 'sakura', 'bloom', 'soft', 'flower'] },
  { emoji: '🌼', name: 'blossom', category: 'nature', keywords: ['blossom', 'flower', 'yellow', 'daisy', 'gentle'] },
  { emoji: '🌺', name: 'hibiscus', category: 'nature', keywords: ['hibiscus', 'flower', 'tropical', 'island'] },
  { emoji: '💐', name: 'bouquet', category: 'nature', keywords: ['bouquet', 'flowers', 'gift'] },
  { emoji: '🌱', name: 'seedling', category: 'nature', keywords: ['seedling', 'growth', 'mindful', 'nature', 'plant', 'sprout'] },
  { emoji: '🌿', name: 'herb', category: 'nature', keywords: ['herb', 'leaves', 'green', 'calm', 'tea'] },
  { emoji: '☘️', name: 'shamrock', category: 'nature', keywords: ['shamrock', 'green', 'lucky'] },
  { emoji: '🍀', name: 'four leaf clover', category: 'nature', keywords: ['four leaf clover', 'luck', 'fortune'] },
  { emoji: '🪴', name: 'potted plant', category: 'nature', keywords: ['potted plant', 'indoor', 'home', 'calm', 'peace'] },
  { emoji: '🍃', name: 'fluttering leaf', category: 'nature', keywords: ['leaf', 'wind', 'breeze', 'autumn'] },
  { emoji: '🍂', name: 'fallen leaf', category: 'nature', keywords: ['leaf', 'autumn', 'fall', 'reflect'] },
  { emoji: '🍁', name: 'maple leaf', category: 'nature', keywords: ['maple leaf', 'autumn', 'canada', 'fall'] },
  { emoji: '🌲', name: 'evergreen tree', category: 'nature', keywords: ['tree', 'pine', 'forest', 'nature'] },
  { emoji: '🌳', name: 'deciduous tree', category: 'nature', keywords: ['tree', 'nature', 'park', 'green'] },
  { emoji: '🌴', name: 'palm tree', category: 'nature', keywords: ['palm tree', 'beach', 'tropical', 'vacation'] },
  { emoji: '🌵', name: 'cactus', category: 'nature', keywords: ['cactus', 'desert', 'dry', 'plant'] },
  { emoji: '🌾', name: 'sheaf of rice', category: 'nature', keywords: ['harvest', 'grain', 'calm'] },
  { emoji: '🍄', name: 'mushroom', category: 'nature', keywords: ['forest', 'nature', 'mushroom'] },
  { emoji: '🌊', name: 'water wave', category: 'nature', keywords: ['ocean', 'sea', 'flow', 'tide', 'fluid'] },
  { emoji: '🌈', name: 'rainbow', category: 'nature', keywords: ['colors', 'hope', 'bridge'] },
  { emoji: '🔥', name: 'fire flame', category: 'nature', keywords: ['fire', 'flame', 'lit', 'hot'] },
  { emoji: '💧', name: 'droplet', category: 'nature', keywords: ['water', 'rain', 'tear'] },
  { emoji: '⚡', name: 'high voltage', category: 'nature', keywords: ['lightning', 'energy', 'thunder'] },
  { emoji: '❄️', name: 'snowflake', category: 'nature', keywords: ['snow', 'winter', 'cool', 'ice'] },

  // ==========================================
  // 5. UNIVERSE & SPACE (Planets, Moons, Stars, Galaxies, Rockets, Aliens, UFOs, Satellites)
  // ==========================================
  { emoji: '☀️', name: 'sun', category: 'space', keywords: ['sun', 'solar', 'day', 'light', 'warmth', 'universe'] },
  { emoji: '🌞', name: 'sun with face', category: 'space', keywords: ['sun', 'morning', 'face', 'warmth', 'universe'] },
  { emoji: '🪐', name: 'ringed planet', category: 'space', keywords: ['planet', 'saturn', 'space', 'rings', 'orbit', 'universe', 'cosmos'] },
  { emoji: '🌍', name: 'globe showing europe-africa', category: 'space', keywords: ['earth', 'globe', 'world', 'planet', 'europe', 'africa', 'space'] },
  { emoji: '🌎', name: 'globe showing americas', category: 'space', keywords: ['earth', 'globe', 'world', 'planet', 'america', 'space'] },
  { emoji: '🌏', name: 'globe showing asia-australia', category: 'space', keywords: ['earth', 'globe', 'world', 'planet', 'asia', 'australia', 'space'] },
  { emoji: '🌕', name: 'full moon', category: 'space', keywords: ['moon', 'full moon', 'night', 'reflection', 'lunar', 'space'] },
  { emoji: '🌖', name: 'waning gibbous moon', category: 'space', keywords: ['moon', 'waning', 'lunar', 'space'] },
  { emoji: '🌓', name: 'first quarter moon', category: 'space', keywords: ['moon', 'quarter', 'half moon', 'space'] },
  { emoji: '🌙', name: 'crescent moon', category: 'space', keywords: ['crescent moon', 'moon', 'night', 'calm', 'dream', 'space'] },
  { emoji: '🌑', name: 'new moon', category: 'space', keywords: ['new moon', 'dark moon', 'lunar', 'night', 'space'] },
  { emoji: '🌚', name: 'new moon face', category: 'space', keywords: ['moon face', 'night', 'mystery', 'space'] },
  { emoji: '⭐', name: 'star', category: 'space', keywords: ['star', 'bright', 'night', 'space', 'astronomy'] },
  { emoji: '🌟', name: 'glowing star', category: 'space', keywords: ['glowing star', 'shine', 'bright', 'sparkle', 'cosmos', 'space'] },
  { emoji: '✨', name: 'sparkles', category: 'space', keywords: ['sparkles', 'magic', 'shine', 'stars', 'cosmic', 'space'] },
  { emoji: '☄️', name: 'comet', category: 'space', keywords: ['comet', 'ice', 'dust', 'tail', 'space', 'universe', 'cosmos'] },
  { emoji: '🌠', name: 'shooting star', category: 'space', keywords: ['shooting star', 'meteor', 'wish', 'night sky', 'space', 'cosmos'] },
  { emoji: '🌌', name: 'milky way galaxy', category: 'space', keywords: ['milky way', 'galaxy', 'universe', 'stars', 'cosmos', 'space', 'nebula'] },
  { emoji: '🚀', name: 'rocket', category: 'space', keywords: ['rocket', 'space', 'launch', 'speed', 'future', 'spaceship', 'nasa', 'isro'] },
  { emoji: '🛸', name: 'flying saucer / ufo', category: 'space', keywords: ['flying saucer', 'ufo', 'alien', 'spaceship', 'extraterrestrial', 'sci-fi', 'space'] },
  { emoji: '🛰️', name: 'satellite', category: 'space', keywords: ['satellite', 'orbit', 'space', 'technology', 'communication', 'station'] },
  { emoji: '🔭', name: 'telescope', category: 'space', keywords: ['telescope', 'astronomy', 'stargazing', 'space', 'look', 'planets'] },
  { emoji: '👨‍🚀', name: 'astronaut', category: 'space', keywords: ['astronaut', 'spaceman', 'cosmonaut', 'space', 'nasa'] },
  { emoji: '👩‍🚀', name: 'woman astronaut', category: 'space', keywords: ['astronaut', 'spacewoman', 'cosmonaut', 'space'] },
  { emoji: '👽', name: 'alien', category: 'space', keywords: ['alien', 'extraterrestrial', 'ufo', 'martian', 'space', 'cosmic'] },
  { emoji: '👾', name: 'alien monster', category: 'space', keywords: ['alien monster', 'space invader', 'video game', 'retro', 'arcade', 'space'] },

  // ==========================================
  // 6. COUNTRY FLAGS (All Supported Unicode Flags with Rich Search)
  // ==========================================
  // Priority & South Asia
  { emoji: '🇮🇳', name: 'flag: India', category: 'flags', keywords: ['india', 'bharat', 'indian', 'hindustan', 'tiranga', 'flag', 'asia', 'new delhi'] },
  { emoji: '🇧🇩', name: 'flag: Bangladesh', category: 'flags', keywords: ['bangladesh', 'bangladeshi', 'bengal', 'dhaka', 'flag', 'asia'] },
  { emoji: '🇵🇰', name: 'flag: Pakistan', category: 'flags', keywords: ['pakistan', 'pakistani', 'islamabad', 'flag', 'asia'] },
  { emoji: '🇳🇵', name: 'flag: Nepal', category: 'flags', keywords: ['nepal', 'nepali', 'himalaya', 'kathmandu', 'flag', 'asia'] },
  { emoji: '🇱🇰', name: 'flag: Sri Lanka', category: 'flags', keywords: ['sri lanka', 'lankan', 'colombo', 'flag', 'asia'] },
  { emoji: '🇦🇫', name: 'flag: Afghanistan', category: 'flags', keywords: ['afghanistan', 'afghan', 'kabul', 'flag', 'asia'] },
  { emoji: '🇧🇹', name: 'flag: Bhutan', category: 'flags', keywords: ['bhutan', 'bhutanese', 'thimphu', 'flag', 'asia'] },
  { emoji: '🇲🇻', name: 'flag: Maldives', category: 'flags', keywords: ['maldives', 'maldivian', 'male', 'flag', 'island', 'asia'] },
  // Major Global Powers & Americas
  { emoji: '🇺🇸', name: 'flag: United States', category: 'flags', keywords: ['usa', 'united states', 'america', 'american', 'us', 'flag', 'washington'] },
  { emoji: '🇬🇧', name: 'flag: United Kingdom', category: 'flags', keywords: ['uk', 'united kingdom', 'britain', 'british', 'england', 'scotland', 'wales', 'flag', 'union jack', 'london'] },
  { emoji: '🇨🇦', name: 'flag: Canada', category: 'flags', keywords: ['canada', 'canadian', 'maple', 'flag', 'ottawa'] },
  { emoji: '🇦🇺', name: 'flag: Australia', category: 'flags', keywords: ['australia', 'australian', 'aussie', 'flag', 'canberra', 'sydney'] },
  { emoji: '🇧🇷', name: 'flag: Brazil', category: 'flags', keywords: ['brazil', 'brazilian', 'brasil', 'rio', 'brasilia', 'flag', 'south america'] },
  { emoji: '🇦🇷', name: 'flag: Argentina', category: 'flags', keywords: ['argentina', 'argentine', 'buenos aires', 'flag', 'south america'] },
  { emoji: '🇲🇽', name: 'flag: Mexico', category: 'flags', keywords: ['mexico', 'mexican', 'mexico city', 'flag'] },
  { emoji: '🇨🇴', name: 'flag: Colombia', category: 'flags', keywords: ['colombia', 'colombian', 'bogota', 'flag', 'south america'] },
  { emoji: '🇨🇱', name: 'flag: Chile', category: 'flags', keywords: ['chile', 'chilean', 'santiago', 'flag', 'south america'] },
  { emoji: '🇵🇪', name: 'flag: Peru', category: 'flags', keywords: ['peru', 'peruvian', 'lima', 'flag', 'south america'] },
  { emoji: '🇻🇪', name: 'flag: Venezuela', category: 'flags', keywords: ['venezuela', 'venezuelan', 'caracas', 'flag', 'south america'] },
  { emoji: '🇪🇨', name: 'flag: Ecuador', category: 'flags', keywords: ['ecuador', 'ecuadorian', 'quito', 'flag', 'south america'] },
  { emoji: '🇧🇴', name: 'flag: Bolivia', category: 'flags', keywords: ['bolivia', 'bolivian', 'la paz', 'flag', 'south america'] },
  { emoji: '🇵🇾', name: 'flag: Paraguay', category: 'flags', keywords: ['paraguay', 'paraguayan', 'asuncion', 'flag', 'south america'] },
  { emoji: '🇺🇾', name: 'flag: Uruguay', category: 'flags', keywords: ['uruguay', 'uruguayan', 'montevideo', 'flag', 'south america'] },
  { emoji: '🇨🇺', name: 'flag: Cuba', category: 'flags', keywords: ['cuba', 'cuban', 'havana', 'flag', 'caribbean'] },
  { emoji: '🇯🇲', name: 'flag: Jamaica', category: 'flags', keywords: ['jamaica', 'jamaican', 'kingston', 'flag', 'caribbean'] },
  { emoji: '🇩🇴', name: 'flag: Dominican Republic', category: 'flags', keywords: ['dominican republic', 'santo domingo', 'flag', 'caribbean'] },
  { emoji: '🇵🇷', name: 'flag: Puerto Rico', category: 'flags', keywords: ['puerto rico', 'san juan', 'flag', 'caribbean'] },
  { emoji: '🇨🇷', name: 'flag: Costa Rica', category: 'flags', keywords: ['costa rica', 'san jose', 'flag', 'central america'] },
  { emoji: '🇵🇦', name: 'flag: Panama', category: 'flags', keywords: ['panama', 'panama city', 'canal', 'flag', 'central america'] },
  { emoji: '🇬🇹', name: 'flag: Guatemala', category: 'flags', keywords: ['guatemala', 'guatemala city', 'flag', 'central america'] },
  { emoji: '🇭🇳', name: 'flag: Honduras', category: 'flags', keywords: ['honduras', 'tegucigalpa', 'flag', 'central america'] },
  { emoji: '🇸🇻', name: 'flag: El Salvador', category: 'flags', keywords: ['el salvador', 'san salvador', 'flag', 'central america'] },
  { emoji: '🇧🇸', name: 'flag: Bahamas', category: 'flags', keywords: ['bahamas', 'nassau', 'flag', 'caribbean'] },
  { emoji: '🇹🇹', name: 'flag: Trinidad & Tobago', category: 'flags', keywords: ['trinidad and tobago', 'port of spain', 'flag', 'caribbean'] },
  // East & Southeast Asia
  { emoji: '🇯🇵', name: 'flag: Japan', category: 'flags', keywords: ['japan', 'japanese', 'nihon', 'nippon', 'tokyo', 'flag', 'asia'] },
  { emoji: '🇰🇷', name: 'flag: South Korea', category: 'flags', keywords: ['south korea', 'korea', 'korean', 'seoul', 'flag', 'asia'] },
  { emoji: '🇨🇳', name: 'flag: China', category: 'flags', keywords: ['china', 'chinese', 'beijing', 'flag', 'asia'] },
  { emoji: '🇹🇼', name: 'flag: Taiwan', category: 'flags', keywords: ['taiwan', 'taiwanese', 'taipei', 'flag', 'asia'] },
  { emoji: '🇭🇰', name: 'flag: Hong Kong', category: 'flags', keywords: ['hong kong', 'hk', 'flag', 'asia'] },
  { emoji: '🇸🇬', name: 'flag: Singapore', category: 'flags', keywords: ['singapore', 'singaporean', 'flag', 'asia'] },
  { emoji: '🇲🇾', name: 'flag: Malaysia', category: 'flags', keywords: ['malaysia', 'malaysian', 'kuala lumpur', 'flag', 'asia'] },
  { emoji: '🇮🇩', name: 'flag: Indonesia', category: 'flags', keywords: ['indonesia', 'indonesian', 'jakarta', 'flag', 'asia'] },
  { emoji: '🇹🇭', name: 'flag: Thailand', category: 'flags', keywords: ['thailand', 'thai', 'bangkok', 'flag', 'asia'] },
  { emoji: '🇻🇳', name: 'flag: Vietnam', category: 'flags', keywords: ['vietnam', 'vietnamese', 'hanoi', 'flag', 'asia'] },
  { emoji: '🇵🇭', name: 'flag: Philippines', category: 'flags', keywords: ['philippines', 'filipino', 'manila', 'flag', 'asia'] },
  { emoji: '🇲🇲', name: 'flag: Myanmar', category: 'flags', keywords: ['myanmar', 'burma', 'burmese', 'yangon', 'flag', 'asia'] },
  { emoji: '🇰🇭', name: 'flag: Cambodia', category: 'flags', keywords: ['cambodia', 'khmer', 'phnom penh', 'flag', 'asia'] },
  { emoji: '🇱🇦', name: 'flag: Laos', category: 'flags', keywords: ['laos', 'vientiane', 'flag', 'asia'] },
  { emoji: '🇲🇳', name: 'flag: Mongolia', category: 'flags', keywords: ['mongolia', 'ulaanbaatar', 'flag', 'asia'] },
  { emoji: '🇧🇳', name: 'flag: Brunei', category: 'flags', keywords: ['brunei', 'bandar seri begawan', 'flag', 'asia'] },
  // Middle East & North Africa
  { emoji: '🇦🇪', name: 'flag: United Arab Emirates', category: 'flags', keywords: ['uae', 'united arab emirates', 'dubai', 'emirates', 'abu dhabi', 'flag', 'middle east'] },
  { emoji: '🇸🇦', name: 'flag: Saudi Arabia', category: 'flags', keywords: ['saudi arabia', 'saudi', 'arabia', 'riyadh', 'flag', 'middle east'] },
  { emoji: '🇶🇦', name: 'flag: Qatar', category: 'flags', keywords: ['qatar', 'qatari', 'doha', 'flag', 'middle east'] },
  { emoji: '🇰🇼', name: 'flag: Kuwait', category: 'flags', keywords: ['kuwait', 'kuwaiti', 'flag', 'middle east'] },
  { emoji: '🇴🇲', name: 'flag: Oman', category: 'flags', keywords: ['oman', 'omani', 'muscat', 'flag', 'middle east'] },
  { emoji: '🇧🇭', name: 'flag: Bahrain', category: 'flags', keywords: ['bahrain', 'bahraini', 'manama', 'flag', 'middle east'] },
  { emoji: '🇵🇸', name: 'flag: Palestine', category: 'flags', keywords: ['palestine', 'palestinian', 'gaza', 'jerusalem', 'flag', 'middle east'] },
  { emoji: '🇮🇱', name: 'flag: Israel', category: 'flags', keywords: ['israel', 'israeli', 'tel aviv', 'jerusalem', 'flag', 'middle east'] },
  { emoji: '🇯🇴', name: 'flag: Jordan', category: 'flags', keywords: ['jordan', 'jordanian', 'amman', 'flag', 'middle east'] },
  { emoji: '🇱🇧', name: 'flag: Lebanon', category: 'flags', keywords: ['lebanon', 'lebanese', 'beirut', 'flag', 'middle east'] },
  { emoji: '🇮🇶', name: 'flag: Iraq', category: 'flags', keywords: ['iraq', 'iraqi', 'baghdad', 'flag', 'middle east'] },
  { emoji: '🇮🇷', name: 'flag: Iran', category: 'flags', keywords: ['iran', 'iranian', 'persia', 'tehran', 'flag', 'middle east'] },
  { emoji: '🇾🇪', name: 'flag: Yemen', category: 'flags', keywords: ['yemen', 'yemeni', 'sanaa', 'flag', 'middle east'] },
  { emoji: '🇸🇾', name: 'flag: Syria', category: 'flags', keywords: ['syria', 'syrian', 'damascus', 'flag', 'middle east'] },
  { emoji: '🇹🇷', name: 'flag: Turkey', category: 'flags', keywords: ['turkey', 'turkish', 'turkiye', 'istanbul', 'ankara', 'flag'] },
  { emoji: '🇪🇬', name: 'flag: Egypt', category: 'flags', keywords: ['egypt', 'egyptian', 'cairo', 'flag', 'africa', 'middle east'] },
  { emoji: '🇲🇦', name: 'flag: Morocco', category: 'flags', keywords: ['morocco', 'moroccan', 'rabat', 'casablanca', 'flag', 'africa'] },
  { emoji: '🇩🇿', name: 'flag: Algeria', category: 'flags', keywords: ['algeria', 'algerian', 'algiers', 'flag', 'africa'] },
  { emoji: '🇹🇳', name: 'flag: Tunisia', category: 'flags', keywords: ['tunisia', 'tunisian', 'tunis', 'flag', 'africa'] },
  // Europe
  { emoji: '🇩🇪', name: 'flag: Germany', category: 'flags', keywords: ['germany', 'german', 'deutschland', 'flag', 'europe', 'berlin'] },
  { emoji: '🇫🇷', name: 'flag: France', category: 'flags', keywords: ['france', 'french', 'paris', 'flag', 'europe'] },
  { emoji: '🇮🇹', name: 'flag: Italy', category: 'flags', keywords: ['italy', 'italian', 'rome', 'flag', 'europe'] },
  { emoji: '🇪🇸', name: 'flag: Spain', category: 'flags', keywords: ['spain', 'spanish', 'espana', 'flag', 'europe', 'madrid'] },
  { emoji: '🇵🇹', name: 'flag: Portugal', category: 'flags', keywords: ['portugal', 'portuguese', 'lisbon', 'flag', 'europe'] },
  { emoji: '🇳🇱', name: 'flag: Netherlands', category: 'flags', keywords: ['netherlands', 'holland', 'dutch', 'amsterdam', 'flag', 'europe'] },
  { emoji: '🇧🇪', name: 'flag: Belgium', category: 'flags', keywords: ['belgium', 'belgian', 'brussels', 'flag', 'europe'] },
  { emoji: '🇨🇭', name: 'flag: Switzerland', category: 'flags', keywords: ['switzerland', 'swiss', 'bern', 'zurich', 'flag', 'europe'] },
  { emoji: '🇦🇹', name: 'flag: Austria', category: 'flags', keywords: ['austria', 'austrian', 'vienna', 'flag', 'europe'] },
  { emoji: '🇮🇪', name: 'flag: Ireland', category: 'flags', keywords: ['ireland', 'irish', 'dublin', 'flag', 'europe'] },
  { emoji: '🇸🇪', name: 'flag: Sweden', category: 'flags', keywords: ['sweden', 'swedish', 'stockholm', 'flag', 'scandinavia', 'europe'] },
  { emoji: '🇳🇴', name: 'flag: Norway', category: 'flags', keywords: ['norway', 'norwegian', 'oslo', 'flag', 'scandinavia', 'europe'] },
  { emoji: '🇩🇰', name: 'flag: Denmark', category: 'flags', keywords: ['denmark', 'danish', 'copenhagen', 'flag', 'scandinavia', 'europe'] },
  { emoji: '🇫🇮', name: 'flag: Finland', category: 'flags', keywords: ['finland', 'finnish', 'helsinki', 'flag', 'scandinavia', 'europe'] },
  { emoji: '🇵🇱', name: 'flag: Poland', category: 'flags', keywords: ['poland', 'polish', 'warsaw', 'flag', 'europe'] },
  { emoji: '🇺🇦', name: 'flag: Ukraine', category: 'flags', keywords: ['ukraine', 'ukrainian', 'kyiv', 'flag', 'europe'] },
  { emoji: '🇷🇺', name: 'flag: Russia', category: 'flags', keywords: ['russia', 'russian', 'moscow', 'flag'] },
  { emoji: '🇬🇷', name: 'flag: Greece', category: 'flags', keywords: ['greece', 'greek', 'athens', 'flag', 'europe'] },
  { emoji: '🇨🇿', name: 'flag: Czech Republic', category: 'flags', keywords: ['czech republic', 'czechia', 'prague', 'flag', 'europe'] },
  { emoji: '🇭🇺', name: 'flag: Hungary', category: 'flags', keywords: ['hungary', 'hungarian', 'budapest', 'flag', 'europe'] },
  { emoji: '🇷🇴', name: 'flag: Romania', category: 'flags', keywords: ['romania', 'romanian', 'bucharest', 'flag', 'europe'] },
  { emoji: '🇧🇬', name: 'flag: Bulgaria', category: 'flags', keywords: ['bulgaria', 'bulgarian', 'sofia', 'flag', 'europe'] },
  { emoji: '🇭🇷', name: 'flag: Croatia', category: 'flags', keywords: ['croatia', 'croatian', 'zagreb', 'flag', 'europe'] },
  { emoji: '🇷🇸', name: 'flag: Serbia', category: 'flags', keywords: ['serbia', 'serbian', 'belgrade', 'flag', 'europe'] },
  { emoji: '🇸🇰', name: 'flag: Slovakia', category: 'flags', keywords: ['slovakia', 'slovak', 'bratislava', 'flag', 'europe'] },
  { emoji: '🇸🇮', name: 'flag: Slovenia', category: 'flags', keywords: ['slovenia', 'slovenian', 'ljubljana', 'flag', 'europe'] },
  { emoji: '🇮🇸', name: 'flag: Iceland', category: 'flags', keywords: ['iceland', 'icelandic', 'reykjavik', 'flag', 'europe'] },
  { emoji: '🇱🇺', name: 'flag: Luxembourg', category: 'flags', keywords: ['luxembourg', 'flag', 'europe'] },
  { emoji: '🇲🇨', name: 'flag: Monaco', category: 'flags', keywords: ['monaco', 'monte carlo', 'flag', 'europe'] },
  { emoji: '🇨🇾', name: 'flag: Cyprus', category: 'flags', keywords: ['cyprus', 'cypriot', 'nicosia', 'flag', 'europe'] },
  { emoji: '🇲🇹', name: 'flag: Malta', category: 'flags', keywords: ['malta', 'maltese', 'valletta', 'flag', 'europe'] },
  { emoji: '🇧🇾', name: 'flag: Belarus', category: 'flags', keywords: ['belarus', 'minsk', 'flag', 'europe'] },
  { emoji: '🇪🇪', name: 'flag: Estonia', category: 'flags', keywords: ['estonia', 'estonian', 'tallinn', 'baltic', 'flag', 'europe'] },
  { emoji: '🇱🇻', name: 'flag: Latvia', category: 'flags', keywords: ['latvia', 'latvian', 'riga', 'baltic', 'flag', 'europe'] },
  { emoji: '🇱🇹', name: 'flag: Lithuania', category: 'flags', keywords: ['lithuania', 'lithuanian', 'vilnius', 'baltic', 'flag', 'europe'] },
  { emoji: '🇦🇱', name: 'flag: Albania', category: 'flags', keywords: ['albania', 'albanian', 'tirana', 'flag', 'europe'] },
  { emoji: '🇧🇦', name: 'flag: Bosnia & Herzegovina', category: 'flags', keywords: ['bosnia and herzegovina', 'sarajevo', 'flag', 'europe'] },
  { emoji: '🇬🇪', name: 'flag: Georgia', category: 'flags', keywords: ['georgia', 'tbilisi', 'caucasus', 'flag'] },
  { emoji: '🇦🇲', name: 'flag: Armenia', category: 'flags', keywords: ['armenia', 'armenian', 'yerevan', 'caucasus', 'flag'] },
  { emoji: '🇦🇿', name: 'flag: Azerbaijan', category: 'flags', keywords: ['azerbaijan', 'azeri', 'baku', 'caucasus', 'flag'] },
  // Oceania
  { emoji: '🇳🇿', name: 'flag: New Zealand', category: 'flags', keywords: ['new zealand', 'kiwi', 'auckland', 'wellington', 'flag', 'oceania'] },
  { emoji: '🇫🇯', name: 'flag: Fiji', category: 'flags', keywords: ['fiji', 'fijian', 'suva', 'flag', 'oceania'] },
  { emoji: '🇵🇬', name: 'flag: Papua New Guinea', category: 'flags', keywords: ['papua new guinea', 'png', 'flag', 'oceania'] },
  { emoji: '🇼🇸', name: 'flag: Samoa', category: 'flags', keywords: ['samoa', 'flag', 'oceania'] },
  { emoji: '🇹🇴', name: 'flag: Tonga', category: 'flags', keywords: ['tonga', 'flag', 'oceania'] },
  // Sub-Saharan Africa
  { emoji: '🇿🇦', name: 'flag: South Africa', category: 'flags', keywords: ['south africa', 'african', 'pretoria', 'cape town', 'flag'] },
  { emoji: '🇳🇬', name: 'flag: Nigeria', category: 'flags', keywords: ['nigeria', 'nigerian', 'lagos', 'abuja', 'flag', 'africa'] },
  { emoji: '🇰🇪', name: 'flag: Kenya', category: 'flags', keywords: ['kenya', 'kenyan', 'nairobi', 'flag', 'africa'] },
  { emoji: '🇬🇭', name: 'flag: Ghana', category: 'flags', keywords: ['ghana', 'ghanaian', 'accra', 'flag', 'africa'] },
  { emoji: '🇪🇹', name: 'flag: Ethiopia', category: 'flags', keywords: ['ethiopia', 'ethiopian', 'addis ababa', 'flag', 'africa'] },
  { emoji: '🇺🇬', name: 'flag: Uganda', category: 'flags', keywords: ['uganda', 'ugandan', 'kampala', 'flag', 'africa'] },
  { emoji: '🇹🇿', name: 'flag: Tanzania', category: 'flags', keywords: ['tanzania', 'tanzanian', 'dodoma', 'dar es salaam', 'flag', 'africa'] },
  { emoji: '🇷🇼', name: 'flag: Rwanda', category: 'flags', keywords: ['rwanda', 'rwandan', 'kigali', 'flag', 'africa'] },
  { emoji: '🇸🇳', name: 'flag: Senegal', category: 'flags', keywords: ['senegal', 'senegalese', 'dakar', 'flag', 'africa'] },
  { emoji: '🇨🇮', name: 'flag: Côte d’Ivoire', category: 'flags', keywords: ['ivory coast', 'cote d\'ivoire', 'abidjan', 'flag', 'africa'] },
  { emoji: '🇨🇲', name: 'flag: Cameroon', category: 'flags', keywords: ['cameroon', 'cameroonian', 'yaounde', 'flag', 'africa'] },
  { emoji: '🇿🇼', name: 'flag: Zimbabwe', category: 'flags', keywords: ['zimbabwe', 'zimbabwean', 'harare', 'flag', 'africa'] },
  { emoji: '🇸🇩', name: 'flag: Sudan', category: 'flags', keywords: ['sudan', 'sudanese', 'khartoum', 'flag', 'africa'] },
  { emoji: '🇲🇺', name: 'flag: Mauritius', category: 'flags', keywords: ['mauritius', 'port louis', 'island', 'flag', 'africa'] },
  { emoji: '🇲🇬', name: 'flag: Madagascar', category: 'flags', keywords: ['madagascar', 'antananarivo', 'flag', 'africa'] },
  // International Organizations & Identity Flags
  { emoji: '🇺🇳', name: 'flag: United Nations', category: 'flags', keywords: ['united nations', 'un', 'global', 'peace', 'flag'] },
  { emoji: '🇪🇺', name: 'flag: European Union', category: 'flags', keywords: ['european union', 'eu', 'europe', 'flag'] },
  { emoji: '🏳️‍🌈', name: 'rainbow pride flag', category: 'flags', keywords: ['rainbow', 'pride', 'lgbtq', 'colors', 'love', 'flag'] },
  { emoji: '🏳️‍⚧️', name: 'transgender flag', category: 'flags', keywords: ['transgender', 'trans', 'pride', 'blue', 'pink', 'white', 'flag'] },
  { emoji: '🏴‍☠️', name: 'pirate flag', category: 'flags', keywords: ['pirate', 'jolly roger', 'skull', 'crossbones', 'flag', 'sea'] },
  { emoji: '🏁', name: 'chequered flag', category: 'flags', keywords: ['chequered flag', 'race', 'finish', 'winner', 'speed', 'racing', 'flag'] },
  { emoji: '🚩', name: 'triangular flag', category: 'flags', keywords: ['red flag', 'triangular flag', 'post', 'marker', 'flag'] },
  { emoji: '🏳️', name: 'white flag', category: 'flags', keywords: ['white flag', 'peace', 'surrender', 'truce', 'flag'] },
  { emoji: '🏴', name: 'black flag', category: 'flags', keywords: ['black flag', 'flag'] },

  // ==========================================
  // 7. FOOD & DRINK
  // ==========================================
  { emoji: '🍵', name: 'teacup without handle', category: 'food', keywords: ['tea', 'green tea', 'matcha', 'calm', 'warm'] },
  { emoji: '☕', name: 'hot beverage', category: 'food', keywords: ['coffee', 'espresso', 'cafe', 'morning'] },
  { emoji: '🧋', name: 'bubble tea', category: 'food', keywords: ['boba', 'bubble tea', 'sweet', 'milk tea'] },
  { emoji: '🫖', name: 'teapot', category: 'food', keywords: ['tea', 'brew', 'warmth'] },
  { emoji: '🍎', name: 'red apple', category: 'food', keywords: ['fruit', 'healthy'] },
  { emoji: '🍊', name: 'tangerine', category: 'food', keywords: ['citrus', 'orange'] },
  { emoji: '🍋', name: 'lemon', category: 'food', keywords: ['sour', 'citrus'] },
  { emoji: '🍌', name: 'banana', category: 'food', keywords: ['fruit', 'yellow'] },
  { emoji: '🍉', name: 'watermelon', category: 'food', keywords: ['summer', 'melon'] },
  { emoji: '🍇', name: 'grapes', category: 'food', keywords: ['fruit', 'purple'] },
  { emoji: '🍓', name: 'strawberry', category: 'food', keywords: ['berry', 'sweet'] },
  { emoji: '🫐', name: 'blueberries', category: 'food', keywords: ['fruit', 'berry'] },
  { emoji: '🥑', name: 'avocado', category: 'food', keywords: ['healthy', 'green'] },
  { emoji: '🥐', name: 'croissant', category: 'food', keywords: ['bakery', 'breakfast'] },
  { emoji: '🥖', name: 'baguette', category: 'food', keywords: ['bread', 'french'] },
  { emoji: '🧀', name: 'cheese', category: 'food', keywords: ['snack', 'dairy'] },
  { emoji: '🍕', name: 'pizza', category: 'food', keywords: ['pizza', 'cheese', 'slice', 'italian'] },
  { emoji: '🌮', name: 'taco', category: 'food', keywords: ['taco', 'mexican', 'food'] },
  { emoji: '🍣', name: 'sushi', category: 'food', keywords: ['sushi', 'japanese', 'fish', 'rice'] },
  { emoji: '🥗', name: 'green salad', category: 'food', keywords: ['healthy', 'bowl'] },
  { emoji: '🥣', name: 'bowl with spoon', category: 'food', keywords: ['soup', 'cereal'] },
  { emoji: '🍜', name: 'steaming bowl', category: 'food', keywords: ['ramen', 'noodles'] },
  { emoji: '🎂', name: 'birthday cake', category: 'food', keywords: ['cake', 'birthday', 'sweet'] },
  { emoji: '🍦', name: 'ice cream', category: 'food', keywords: ['ice cream', 'dessert', 'sweet'] },

  // ==========================================
  // 8. TRAVEL & PLACES
  // ==========================================
  { emoji: '✈️', name: 'airplane', category: 'travel', keywords: ['fly', 'travel', 'trip', 'flight'] },
  { emoji: '⛵', name: 'sailboat', category: 'travel', keywords: ['sea', 'wind', 'glide', 'boat'] },
  { emoji: '🚲', name: 'bicycle', category: 'travel', keywords: ['bike', 'ride', 'cycle'] },
  { emoji: '🏕️', name: 'camping', category: 'travel', keywords: ['tent', 'outdoors', 'nature', 'camp'] },
  { emoji: '🏖️', name: 'beach with umbrella', category: 'travel', keywords: ['sand', 'sun', 'vacation', 'beach'] },
  { emoji: '⛰️', name: 'mountain', category: 'travel', keywords: ['climb', 'height', 'nature'] },
  { emoji: '🏔️', name: 'snow-capped mountain', category: 'travel', keywords: ['peak', 'alpine', 'snow'] },
  { emoji: '⛺', name: 'tent', category: 'travel', keywords: ['camp', 'shelter'] },
  { emoji: '🏠', name: 'house', category: 'travel', keywords: ['home', 'shelter'] },
  { emoji: '🌆', name: 'cityscape at dusk', category: 'travel', keywords: ['city', 'sunset', 'evening'] },
  { emoji: '🌉', name: 'bridge at night', category: 'travel', keywords: ['bridge', 'connect', 'night'] },

  // ==========================================
  // 9. ACTIVITIES & OBJECTS
  // ==========================================
  { emoji: '🎨', name: 'artist palette', category: 'activities', keywords: ['art', 'paint', 'creative', 'design'] },
  { emoji: '🎭', name: 'performing arts', category: 'activities', keywords: ['theater', 'drama'] },
  { emoji: '👑', name: 'crown', category: 'activities', keywords: ['crown', 'queen', 'king', 'attitude', 'royal', 'boss', 'winner'] },
  { emoji: '🏆', name: 'trophy', category: 'activities', keywords: ['win', 'prize', 'award', 'champ'] },
  { emoji: '🥇', name: 'gold medal', category: 'activities', keywords: ['first', 'winner', 'gold'] },
  { emoji: '🥈', name: 'silver medal', category: 'activities', keywords: ['second', 'silver'] },
  { emoji: '🥉', name: 'bronze medal', category: 'activities', keywords: ['third', 'bronze'] },
  { emoji: '🎯', name: 'bullseye', category: 'activities', keywords: ['target', 'aim', 'focus', 'goal'] },
  { emoji: '🧩', name: 'puzzle piece', category: 'activities', keywords: ['connect', 'clue', 'solve'] },
  { emoji: '🎲', name: 'game die', category: 'activities', keywords: ['game', 'chance'] },
  { emoji: '♟️', name: 'chess pawn', category: 'activities', keywords: ['strategy', 'patience'] },
  { emoji: '🎸', name: 'guitar', category: 'activities', keywords: ['music', 'song'] },
  { emoji: '🎹', name: 'musical keyboard', category: 'activities', keywords: ['piano', 'harmony'] },
  { emoji: '🎧', name: 'headphones', category: 'activities', keywords: ['listen', 'audio', 'music', 'focus'] },
  { emoji: '🎤', name: 'microphone', category: 'activities', keywords: ['sing', 'karaoke', 'voice'] },
  { emoji: '🎉', name: 'party popper', category: 'activities', keywords: ['celebrate', 'congrats', 'party', 'cheer'] },
  { emoji: '🎊', name: 'confetti ball', category: 'activities', keywords: ['celebration', 'party'] },
  { emoji: '🎈', name: 'balloon', category: 'activities', keywords: ['birthday', 'party'] },
  { emoji: '🎁', name: 'wrapped gift', category: 'activities', keywords: ['present', 'gift', 'birthday'] },
  { emoji: '🪄', name: 'magic wand', category: 'activities', keywords: ['magic', 'miracle'] },
  { emoji: '⚽', name: 'soccer ball', category: 'activities', keywords: ['football', 'sport'] },
  { emoji: '🏀', name: 'basketball', category: 'activities', keywords: ['sports', 'hoop'] },
  { emoji: '🎾', name: 'tennis', category: 'activities', keywords: ['ball', 'game'] },
  { emoji: '💡', name: 'light bulb', category: 'activities', keywords: ['idea', 'insight', 'clarity'] },
  { emoji: '📚', name: 'books', category: 'activities', keywords: ['read', 'learn', 'knowledge', 'study'] },
  { emoji: '📖', name: 'open book', category: 'activities', keywords: ['reading', 'story'] },
  { emoji: '📝', name: 'memo', category: 'activities', keywords: ['note', 'write', 'journal'] },
  { emoji: '🔒', name: 'locked', category: 'activities', keywords: ['secure', 'privacy', 'safe'] },
  { emoji: '🔑', name: 'key', category: 'activities', keywords: ['unlock', 'access'] },
  { emoji: '🔮', name: 'crystal ball', category: 'activities', keywords: ['magic', 'vision'] },
  { emoji: '💎', name: 'gem stone', category: 'activities', keywords: ['diamond', 'precious', 'shine'] },
  { emoji: '🔔', name: 'bell', category: 'activities', keywords: ['ring', 'notification'] },
  { emoji: '🪞', name: 'mirror', category: 'activities', keywords: ['reflection', 'soul'] },
  { emoji: '⌛', name: 'hourglass', category: 'activities', keywords: ['time', 'patience', 'moment'] },
  { emoji: '📸', name: 'camera', category: 'activities', keywords: ['photo', 'capture', 'picture'] },
];

const RECENT_KEY = 'mindo_recent_emojis';
const DEFAULT_RECENTS = ['🤍', '✨', '🌱', '🧘', '🍵', '🙏', '💙', '🕊️'];

interface EmojiPickerProps {
  onSelectEmoji: (emoji: string) => void;
  onClose: () => void;
  className?: string;
}

export const EmojiPicker: React.FC<EmojiPickerProps> = ({
  onSelectEmoji,
  onClose,
  className = '',
}) => {
  const [activeCategory, setActiveCategory] = useState<string>('hearts');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [recentEmojis, setRecentEmojis] = useState<string[]>(DEFAULT_RECENTS);
  const pickerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Load saved recents
  useEffect(() => {
    try {
      const stored = localStorage.getItem(RECENT_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setRecentEmojis(parsed);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  // Handle outside click & escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [onClose]);

  const handlePickEmoji = (emoji: string) => {
    // Add to recents
    const nextRecents = [emoji, ...recentEmojis.filter((e) => e !== emoji)].slice(0, 24);
    setRecentEmojis(nextRecents);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(nextRecents));
    } catch {
      // ignore
    }
    onSelectEmoji(emoji);
  };

  const filteredEmojis = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      if (activeCategory === 'recent') {
        return recentEmojis.map((emoji) => {
          const item = EMOJI_DATABASE.find((e) => e.emoji === emoji);
          return item || { emoji, name: 'recent', category: 'recent', keywords: [] };
        });
      }
      return EMOJI_DATABASE.filter((e) => e.category === activeCategory);
    }

    return EMOJI_DATABASE.filter((item) => {
      return (
        item.emoji.includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, activeCategory, recentEmojis]);

  return (
    <div
      ref={pickerRef}
      className={`w-80 sm:w-92 bg-slate-900/95 dark:bg-zinc-950/95 backdrop-blur-xl border border-slate-800/90 rounded-2xl shadow-2xl flex flex-col overflow-hidden z-50 select-none animate-in fade-in zoom-in-95 duration-150 ${className}`}
    >
      {/* Header with Search and Close */}
      <div className="p-3 border-b border-slate-800/80 flex items-center gap-2">
        <div className="relative flex-1 flex items-center">
          <Search className="w-3.5 h-3.5 absolute left-2.5 text-slate-500 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search emojis (India, cat, space, peace...)"
            className="w-full h-8 pl-8 pr-7 bg-slate-950/80 dark:bg-zinc-900/80 border border-slate-800/80 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 text-slate-500 hover:text-slate-300"
              aria-label="Clear emoji search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          onClick={onClose}
          className="w-7 h-7 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
          aria-label="Close emoji picker"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Category Tabs (shown when not searching) */}
      {!searchQuery && (
        <div className="flex items-center px-2 py-1.5 border-b border-slate-800/60 bg-slate-950/40 gap-1 overflow-x-auto no-scrollbar">
          {EMOJI_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                title={cat.label}
                aria-label={cat.label}
                className={`p-1.5 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                  isActive
                    ? 'text-cyan-400 bg-cyan-500/15 border border-cyan-500/30 shadow-xs'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>
      )}

      {/* Emoji Grid Area */}
      <div className="h-60 overflow-y-auto p-2.5">
        {filteredEmojis.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4 text-slate-400 gap-1">
            <Smile className="w-6 h-6 text-slate-600 mb-1" />
            <p className="text-xs font-medium text-slate-300">No emojis found</p>
            <span className="text-[10px] text-slate-500">Try searching another keyword (e.g. India, cat, moon)</span>
          </div>
        ) : (
          <div>
            <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider px-1 pb-1.5 flex items-center justify-between">
              <span>
                {searchQuery
                  ? `Results (${filteredEmojis.length})`
                  : EMOJI_CATEGORIES.find((c) => c.id === activeCategory)?.label || 'Emojis'}
              </span>
              <span className="text-[9px] text-slate-500 font-normal">
                {filteredEmojis.length} emojis
              </span>
            </div>
            <div className="grid grid-cols-7 sm:grid-cols-8 gap-1">
              {filteredEmojis.map((item, idx) => {
                const flagCode = getFlagCountryCode(item.emoji);
                return (
                  <button
                    key={`${item.emoji}_${idx}`}
                    type="button"
                    onClick={() => handlePickEmoji(item.emoji)}
                    title={item.name}
                    aria-label={item.name}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-lg hover:bg-cyan-500/20 hover:scale-115 active:scale-95 transition-transform duration-100 cursor-pointer"
                  >
                    {flagCode ? (
                      <span className="relative flex items-center justify-center w-6 h-4 overflow-hidden rounded-[3px] shadow-xs border border-white/20 bg-slate-800/80 shrink-0">
                        <img
                          src={`https://flagcdn.com/${flagCode}.svg`}
                          alt={item.name}
                          loading="lazy"
                          className="w-full h-full object-cover pointer-events-none select-none"
                          onError={(e) => {
                            (e.currentTarget as HTMLElement).style.display = 'none';
                            const fallback = e.currentTarget.parentElement?.querySelector('.fallback-flag') as HTMLElement;
                            if (fallback) fallback.style.display = 'inline';
                          }}
                        />
                        <span className="fallback-flag hidden text-xs leading-none select-none">{item.emoji}</span>
                      </span>
                    ) : (
                      <span className="select-none leading-none">{item.emoji}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Footer Branding Tip */}
      <div className="p-2 border-t border-slate-800/80 bg-slate-950/60 flex items-center justify-between text-[11px] text-slate-400 px-3">
        <span className="flex items-center gap-1.5 text-cyan-400">
          <Sparkles className="w-3 h-3" />
          <span>MINDO Universal Expressions</span>
        </span>
        <span className="text-[10px] text-slate-500 font-mono">Unicode 15.0</span>
      </div>
    </div>
  );
};
