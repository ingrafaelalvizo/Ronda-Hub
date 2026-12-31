// Party arenas. See format.ts for the notation.
import { compile, type Source } from './format'

export type Rule = 'dodge' | 'king' | 'heist'
const sources: Source[] = [
  {
    id: 'rebound-court',
    name: 'Rebound court',
    lead: 'Throw the ball at a friend. Portals count as trick shots.',
    tools: 'p',
    hue: 0xff6f61,
    goals: { time: 75, echoes: 9, portals: 9 },
    legend: {
      b: 'ball',
    },
    map: `
##############%%%%%%%%##############
#                                  #
#                                  #
#                b                 #
#            ==========            #
#                                  #
%     S                      S     %
%   ======                ======   %
%                                  %
%               b  b               %
%             ========             %
%                                  %
#                                  #
#    ======              ======    #
#                                  #
#                                  #
#          #            #          #
#  S       #     bb     #       S  #
##############%%%%%%%%##############
####################################`,
  },
  {
    id: 'flip-court',
    name: 'Flip court',
    lead: 'The middle falls up. Aim accordingly.',
    tools: 'p',
    hue: 0xb18cff,
    goals: { time: 75, echoes: 9, portals: 9 },
    legend: {
      b: 'ball',
      f: 'field d=up w=8 h=17',
    },
    map: `
##############%%%%%%%%##############
#                                  #
#                                  #
#                                  #
#     b                            #
#   =====                  =====   #
%                                  %
%                                  %
%                                  %
%      b                    b      %
%     S                      S     %
%    ====== #          # ======    %
#           #          #           #
#           #          #           #
#           #          #           #
#                                  #
#                                  #
#      S      f  bb         S      #
##OOO#########%%%%%%%%#########OOO##
####################################`,
  },
  {
    id: 'hot-seat',
    name: 'Hot seat',
    lead: 'Stand alone in the light to score. It moves.',
    tools: 'p',
    hue: 0xffd24a,
    goals: { time: 70, echoes: 9, portals: 9 },
    legend: {
      c: 'crown',
      d: 'crown',
      e: 'crown',
      g: 'crown',
      b: 'ball',
    },
    map: `
##############%%%%%%%%##############
#                                  #
#              gggggg              #
#   dddddd     gggggg     eeeeee   #
#   dddddd     gggggg     eeeeee   #
#   dddddd     ======     eeeeee   #
%   ======                ======   %
%                                  %
%                                  %
%                                  %
%          =====    =====          %
%                                  %
#     S                      S     #
#   ======     cccccc     ======   #
#              cccccc              #
#              cccccc              #
#            ##########            #
#  S       b ########## b       S  #
##############%%%%%%%%##############
####################################`,
  },
  {
    id: 'crown-shaft',
    name: 'Crown shaft',
    lead: 'Hold the light, watch the crusher.',
    tools: 'p',
    hue: 0x57e0a0,
    goals: { time: 70, echoes: 9, portals: 9 },
    legend: {
      c: 'crown',
      d: 'crown',
      e: 'crown',
      g: 'crown',
      b: 'ball',
      L: 'lift dy=6 s=3',
      N: 'lift dy=6 s=3.6',
      k: 'crusher w=2 h=7 t=6',
    },
    map: `
##############%%%%%%%%##############
#                k                 #
#                                  #
#  eeeeee                  gggggg  #
#  eeeeee                  gggggg  #
#  eebeee                  gggbgg  #
%  ======                  ======  %
%             cccccccc             %
%             cccccccc             %
%             cccccccc             %
%             ########             %
%             ########             %
#                                  #
#    S   LLL            NNN   S    #
#  =====                    =====  #
#             dddddddd             #
#             dddddddd             #
#   S         dddddddd         S   #
#########OO#~~%%%%%%%%~~#OO#########
####################################`,
  },
  {
    id: 'cube-heist',
    name: 'Cube heist',
    lead: 'Bring cubes home. Steal from everyone else.',
    tools: 'p',
    hue: 0x54c7ff,
    goals: { time: 75, echoes: 9, portals: 9 },
    legend: {
      a: 'base n=2 w=4 h=4',
      b: 'base n=3 w=4 h=4',
      c: 'base n=0 w=4 h=4',
      d: 'base n=1 w=4 h=4',
    },
    map: `
##############%%%%%%%%##############
#                                  #
#                                  #
#                                  #
#                C                 #
#               ====               #
%                                  %
%                                  %
%        =====        =====        %
%                                  %
%                                  %
%c S             C             dS  %
######         C C C          ######
#           ============           #
#                                  #
#     ===                  ===     #
#                                  #
#a S            C C            bS  #
##############%%%%%%%%##############
####################################`,
  },
]
export const arenas = sources.map(compile)
export const rules: Record<string, Rule> = {
  'rebound-court': 'dodge',
  'flip-court': 'dodge',
  'hot-seat': 'king',
  'crown-shaft': 'king',
  'cube-heist': 'heist',
}
