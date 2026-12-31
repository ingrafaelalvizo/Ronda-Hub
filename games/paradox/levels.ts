// The campaign. See format.ts for the notation. Every chamber can be finished alone: solutions.ts proves it.
import { compile, type Source } from './format'

const sources: Source[] = [
  {
    id: 'clock-in',
    name: 'Clock in',
    lead: 'Run, jump and carry. The door wants something heavy.',
    tools: '',
    hue: 0x46d9ff,
    goals: { time: 35, echoes: 0, portals: 0 },
    legend: {
      p: 'plate to=a',
      d: 'door if=a',
    },
    map: `
############################################
#                          #               #
#                          #               #
#                          #               #
#                          #           *   #
#                          #         ===== #
#                          #               #
#                          #           XX  #
#                          #           XX  #
#            C             d         #######
#           ###            d         #######
#  S   +    ###      pp    d   C +   #######
################~~~#########################
############################################`,
  },
  {
    id: 'through-the-wall',
    name: 'Through the wall',
    lead: 'Two clicks, one doorway. Panels accept portals, dark metal does not.',
    tools: 'p',
    hue: 0xff8a3d,
    goals: { time: 40, echoes: 0, portals: 4 },
    legend: {},
    map: `
##############################################
#            #                               #
#            #                               #
#            #                               #
#            %                               %
#            %                               %
#            %                       XX      %
#            %                    +  XX      %
#            #GGGGGG####          ############
#            G      ####          ############
%            G      %###          %###########
%            G      %###    *     %###########
%   S        G   +  %###   ===    %###########
########################~~~~~~~~~~############
##############################################`,
  },
  {
    id: 'long-way-down',
    name: 'Long way down',
    lead: 'Speed survives a portal. Fall far, fly far.',
    tools: 'p',
    hue: 0xffd24a,
    goals: { time: 45, echoes: 0, portals: 4 },
    legend: {},
    map: `
##############################################
#                                            #
%                                            #
%                                            #
%                                            #
#  S                                 *       #
#######              =H==           ===      #
#######               H                  XX  #
#######               H               +  XX  #
#######               H            ###########
#######               H                      #
#######               H                      #
#######               H                      #
#######      #        H                      #
#######      #        H                      #
#######      #        H  +                   #
#######      #~~~~########%%%##%%%############
#######%%%%%%#################################`,
  },
  {
    id: 'yesterdays-help',
    name: "Yesterday's help",
    lead: 'Record yourself, then let your past do the waiting.',
    tools: 'e',
    hue: 0x9d7bff,
    goals: { time: 60, echoes: 3, portals: 0 },
    legend: {
      p: 'plate to=a',
      a: 'door if=a',
      q: 'plate to=b',
      r: 'plate to=c',
      b: 'door if=b+c',
    },
    map: `
##########################################
#              #                 #       #
#              #                 #       #
#              #                 #       #
#              #                 #       #
#              #                 #       #
#              #                 #  *    #
#              #                 # ===   #
#              #     C           #       #
#              a    ###          b       #
#              a    ###          b    XX #
#  S  + pp     a    ###  qq  rr  b  + XX #
##########################################
##########################################`,
  },
  {
    id: 'a-step-in-time',
    name: 'A step in time',
    lead: 'An echo keeps its last pose, even in mid-air.',
    tools: 'e',
    hue: 0x5ee6a8,
    goals: { time: 75, echoes: 3, portals: 0 },
    legend: {
      p: 'plate to=a',
      L: 'lift dy=7 if=a s=3',
    },
    map: `
##############################################
#                                            #
#                                            #
#                                            #
#                                            #
#                                            #
#                                         XX #
#                         + !             XX #
#                       #######        #######
#                       #######        #######
#*                      #######        #######
#==         ###         #######        #######
#           ###         #######        #######
#           ###         #######        #######
#  S   +    ###  pp     #######        #######
#####################LLL#######~~~~~~~~#######
##############################################`,
  },
  {
    id: 'which-way-is-down',
    name: 'Which way is down',
    lead: 'Blue air pulls you up. Levers decide when.',
    tools: '',
    hue: 0x4f9dff,
    goals: { time: 45, echoes: 0, portals: 0 },
    legend: {
      f: 'field d=up w=8 h=13',
      u: 'lever to=a',
      v: 'lever to=b',
      g: 'field d=up w=15 h=13 if=a+!b',
      p: 'plate to=c',
      d: 'door if=c',
      r: 'field d=right w=6 h=13',
    },
    map: `
################################################
################################################
################################################
#        *                 v ##    #           #
#                            ##    #         XX#
#                            ##    #         XX#
#                            ##    #           #
#                            ##    #           #
#                            ##    #           #
#                            ##    #           #
#                       ##         #           #
#                       ##         #           #
#                       ##         #           #
#                       ##         d           #
#                       ##         d           #
#  S   + f        !ug C ##    + pp d !   r     #
##########~~~~~~################################
################################################`,
  },
  {
    id: 'red-light',
    name: 'Red light',
    lead: 'Lasers cook explorers. Cubes and echoes do not mind.',
    tools: 'pe',
    hue: 0xff5b5b,
    goals: { time: 70, echoes: 1, portals: 2 },
    legend: {
      l: 'laser d=left',
      u: 'lever to=b',
      k: 'laser d=down if=b',
      d: 'door if=b',
      n: 'laser d=right',
      s: 'sensor to=c',
      e: 'door if=c',
    },
    map: `
##################################################
#       ############       k   ##            sss #
#       ############           ##                %
#       ############           ##n               %
#       ############           ##   ######       #
#       ############           ##   e    #       #
#       ############           ##   e XX #       #
#       ############           ##   e XX #       #
#*      ############           ##  H######       #
#===    ############           ##  H             #
#                              d   H             #
#                              d   H             %
# S  C     +     l   ! u       d  !H   +  M      %
##################################################
##################################################`,
  },
  {
    id: 'bounce-house',
    name: 'Bounce house',
    lead: 'Blue gel returns your fall. Orange gel forgets to stop you.',
    tools: 'p',
    hue: 0x37c6ff,
    goals: { time: 35, echoes: 0, portals: 2 },
    legend: {},
    map: `
#########################################%%%%#####
#                                                #
#                                                #
#                                                #
#                                                #
#                                                #
#                                                #
#                                             XX #
#                                    *        XX #
#                                   ===      #####
#                                            #####
# S  +         !                    !  +     #####
#######       ###IIIIIIIIIII        #%%%#    #####
#######       ##############        #####    #####
#######       ##############        #####    #####
#######       ##############        #####    #####
#########OOO################~~~~~~~~#####OOOO#####
##################################################`,
  },
  {
    id: 'assembly-line',
    name: 'Assembly line',
    lead: 'Mind the belts, the lifts and everything that comes down.',
    tools: 'e',
    hue: 0xffa53d,
    goals: { time: 50, echoes: 0, portals: 0 },
    legend: {
      b: 'belt w=9 s=-3.4',
      j: 'crusher w=2 h=6 t=2.6',
      k: 'crusher w=2 h=6 t=3.4',
      L: 'lift dx=5 dy=0 s=3',
      m: 'lift dx=0 dy=4 s=2.4',
      c: 'belt w=7 s=3 if=a',
      u: 'lever to=a',
      p: 'plate to=b',
      d: 'door if=b',
    },
    map: `
##################################################
#                                            #   #
#                                            #   #
#                                            #   #
#                                            #   #
#         j   k                              #   #
#                       *                    #   #
#                       ==                   d   #
#                                            d XX#
#                                     + u    d XX#
#                        ==         ##############
#  S  +           !             !C        pp######
########b###########LLL~~~~~mmm~###c##############
##################################################`,
  },
  {
    id: 'updraft',
    name: 'Updraft',
    lead: 'Fans lift you, cubes and spirits.',
    tools: 'p',
    hue: 0x7de0d0,
    goals: { time: 60, echoes: 0, portals: 2 },
    legend: {
      f: 'fan w=3 h=11',
      p: 'plate to=a',
      g: 'fan d=right w=13 h=6 s=16 if=a',
      q: 'plate to=b',
      h: 'fan w=3 h=11 if=b',
    },
    map: `
#####################################%%%%#######
#                                              #
#                                         XX   #
#                                         XX   #
#                                        ===   #
#                                   G    G     #
#                                   G    G     #
#    *                              G qq G     #
#   ===                             GGGGGG     #
#           ! pp  + g                          #
#          ##########                          #
#          ##########                          #
#          ##########             !    +  C h  #
#          ##########            ####%%%########
#          ##########            ###############
#          ##########            ###############
#          ##########            ###############
#  S  C f  ##########            ###############
#####################~~~~~~~~~~~~###############
################################################`,
  },
  {
    id: 'orbital-post',
    name: 'Orbital post',
    lead: 'Deliver the energy orbs. Do not sign for them in person.',
    tools: 'p',
    hue: 0xffe05c,
    goals: { time: 45, echoes: 0, portals: 6 },
    legend: {
      o: 'orb d=right t=5',
      c: 'catcher to=a',
      a: 'door if=a',
      q: 'orb d=down t=4',
      e: 'catcher to=b',
      b: 'door if=b',
    },
    map: `
############cc##############q###################
#                   #               #          #
#                   #               %          #
#                   e               %          %
#                   e               %          %
#                   #               %   XX     %
#                   %               #   XX     %
o                   %  *            #   ####===#
#                   # ====          #          #
#                   #               #          #
#                   #           === #          #
#                   a               b          #
#                   a               b          #
#  S     +          a !       +     b !        #
############%%#############%%%%#######%%%%######
################################################`,
  },
  {
    id: 'ten-seconds-ago',
    name: 'Ten seconds ago',
    lead: 'Buttons forget. You do not.',
    tools: 'e',
    hue: 0xc78bff,
    goals: { time: 45, echoes: 2, portals: 0 },
    legend: {
      t: 'timer to=a t=3',
      a: 'door if=a',
      u: 'timer to=b t=1.5',
      v: 'timer to=c t=1.5',
      b: 'door if=b+c',
    },
    map: `
################################################
#                         #                #   #
#                         #                #   #
#                         #                #   #
#                         #                #   #
#                         #                #   #
#                         #                #   #
#                         #                #   #
#                         #                #   #
#                         #                #   #
#                         a                b   #
#                         a                b XX#
#  t   S     +            a ! u   +     v  b XX#
################################################
################################################`,
  },
  {
    id: 'sideways',
    name: 'Sideways',
    lead: 'Every wall is somebody’s floor.',
    tools: '',
    hue: 0xff7ac3,
    goals: { time: 45, echoes: 0, portals: 0 },
    legend: {
      f: 'field d=right w=7 h=14',
      u: 'lever to=a',
      g: 'field d=right w=10 h=12 if=a',
      p: 'plate to=c',
      d: 'door if=c',
      n: 'laser d=right if=!c',
      h: 'field d=left w=4 h=9',
    },
    map: `
##################################################
#                                 #              #
#                                 #              #
#                                 #              #
#                ! C  u           #              #
#              #########          #              #
#              #########          #              #
#             ~#########          #           XX #
#              #########          #~       +  XX #
#              #########          #~     #########
#              #########          #      #########
#             ~#########          #      #########
#             ~#########g         #h     #########
#              #########          d      #########
#              ########n          d !    #########
#  S  + f      ######### *      pp################
##################################################
##################################################`,
  },
  {
    id: 'paradox',
    name: 'Paradox',
    lead: 'Everything at once. Bring yourself, twice.',
    tools: 'pe',
    hue: 0xffffff,
    goals: { time: 100, echoes: 3, portals: 2 },
    legend: {
      p: 'plate to=a',
      f: 'field d=up w=6 h=16 if=a',
      q: 'plate to=c n=2',
      c: 'door if=c',
      t: 'timer to=d t=4',
      n: 'fan w=3 h=14 if=d',
    },
    map: `
############################################################
############################################################
#                                             #            #
#                                             #            #
#               !                             #            #
#              ###  ==H                       #         XX #
#              ###    H                       #         XX #
#              ###    H                       #        #####
#              ###    H                       #        #####
#              ###    H  *                    #        #####
#              ###    H ===                   #        #####
#              ##%    H                       #        #####
#              ##%    H                       #        #####
#              ##%    H                       #        #####
#              ##%    H               C       #        #####
#              ###    H              ###      c        #####
#              ###    H              ###      c        #####
#  S + ppf     ###    H          ! + ###  qqq c! t  n  #####
##################%%%%#~~~~~~~~#############################
############################################################`,
  },
]
export const chambers = sources.map(compile)
