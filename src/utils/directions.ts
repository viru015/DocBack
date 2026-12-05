import type { ThemeDirection } from '@/types'

export interface DirectionMeta {
  id: ThemeDirection
  name: string
  tagline: string
  description: string
  swatch: {
    canvas: string
    surface: string
    primary: string
    ink: string
  }
}

export const DIRECTIONS: DirectionMeta[] = [
  {
    id: 'archive',
    name: 'Archive',
    tagline: 'Editorial calm',
    description:
      'Warm paper canvas, deep forest-teal accents, and editorial serif headings.',
    swatch: {
      canvas: '#f5f3ee',
      surface: '#ffffff',
      primary: '#0f5e57',
      ink: '#1c1b18',
    },
  },
  {
    id: 'graphite',
    name: 'Graphite',
    tagline: 'Crisp studio',
    description:
      'Cool architectural slate, deep navy accent, and structured geometric precision.',
    swatch: {
      canvas: '#f2f4f7',
      surface: '#ffffff',
      primary: '#1e3a5f',
      ink: '#111827',
    },
  },
  {
    id: 'sandstone',
    name: 'Sandstone',
    tagline: 'Human & warm',
    description:
      'Tactile sand palette, terracotta ink, and relaxed rounded geometry.',
    swatch: {
      canvas: '#f8f3ec',
      surface: '#fffdf9',
      primary: '#b9563a',
      ink: '#2a211b',
    },
  },
]
