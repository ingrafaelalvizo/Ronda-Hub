// Scripts for autopilot.ts that finish each chamber alone.
export const solutions: Record<string, string> = {
  'clock-in': `
    leap 10.6 12.5
    use
    leap 15.2 19.5
    go 20.5
    right 0.1
    use
    wait 0.4
    hop 24
    run 29
    go 30.2
    right 0.3
    left 0.1
    use
    go 34.5
    right 0.1
    use
    wait 0.3
    left 0.3
    hop 35.5
    hop 38
    go 40`,
  'through-the-wall': `
    A 20 3
    B 0 3
    warp left
    land
    go 17
    B 13.5 8.5
    warp right
    land
    go 22.5
    A 45 8.5
    warp left
    go 38`,
  'long-way-down': `
    A 1 14.4
    go 7.2
    B 10 1
    run 8.5
    warp still
    land 22.5
    go 22.5
    rise 12.4
    land 23.8
    go 25.1
    A 27.5 2
    B 32.5 2
    chase y<12.4 right
    warp still
    chase x>35.5 right
    land
    go 41.5`,
  'yesterdays-help': `
    rec
    go 9
    wait 0.3
    cut
    go 13.5
    on a
    go 17
    rec
    go 18.8
    wait 0.3
    cut
    go 17.4
    wait 1.4
    hop 18.9
    hop 21
    use
    hop 24.2
    go 25
    right 0.1
    use
    wait 0.3
    hop 28.4
    rec
    go 30
    wait 0.4
    cut
    on c
    go 38.8`,
  'a-step-in-time': `
    go 9.6
    rec
    wait 0.3
    chase y>2.95 right jump
    cut
    land
    go 9.4
    wait 1
    hop 10.1
    hop 13
    go 15.6
    rec
    wait 4
    go 18
    wait 0.4
    cut
    go 20
    off a
    wait 2.2
    go 22.5
    when y>9.5
    go 29.4
    rec
    run 30.8
    right 0.35 jump
    right 0.35
    cut
    when dead=0
    when dead>0
    when dead=0
    land
    go 29.4
    wait 1
    leap 30.8 35
    hop 40.4
    go 43`,
  'which-way-is-down': `
    run 12
    land 16
    go 16.4
    run 17.4
    land
    go 19.4
    use
    go 21
    land
    go 22.4
    use
    go 27.9
    right 0.1
    use
    wait 0.3
    go 27.2
    use
    land
    go 28
    use
    go 31.4
    right 0.1
    use
    wait 0.3
    hop 34
    go 39
    run 41.4
    when on>0
    chase y>13 up`,
  'red-light': `
    go 3.8
    chase x>15.7 right
    hop 19
    go 26
    rec
    go 27.5
    wait 0.4
    cut
    go 24
    wait 1
    use
    go 29
    go 41.6
    use
    flip
    go 45.1
    right 0.1
    use
    go 43
    A 49 12
    B 49 3
    on c
    go 35.5
    rise 7.5
    chase x>36.2 right
    go 38.8`,
  'bounce-house': `
    run 9
    chase x>14.6 right
    land
    run 27.6
    right 0.5 jump
    land 37
    go 40.2
    A 38 6
    B 42.5 17
    warp left
    when y<4
    when vy>0
    when y>8.6
    chase x>45.6 right
    land
    go 47`,
  'assembly-line': `
    go 6.6
    wait 0.5
    run 18.5
    go 19.4
    wait 3.9
    hop 21.5
    when x>25.8
    hop 26
    wait 1
    hop 29.5
    hop 32.4
    go 34.6
    hop 37
    go 40.4
    use
    run 35.4
    land
    go 34.6
    use
    right 0.1
    use
    on b
    hop 37
    go 47.4`,
  updraft: `
    go 5.6
    use
    run 9.4
    when y>11
    chase x>11.6 right
    land
    go 13.6
    right 0.1
    use
    wait 0.3
    hop 17
    leap 20.8 34
    go 40.6
    A 38.5 7
    B 38.6 19
    go 41.3
    use
    go 39.9
    use
    on b
    run 44.6
    when y>16.6
    chase x<43.4 left
    land`,
  'orbital-post': `
    go 5
    A 20 9
    B 13 2
    on a
    go 10.6
    hop 16
    go 24.6
    A 28.5 1
    B 36 12
    on b
    go 26.2
    hop 32
    go 37.6
    A 40 1
    B 47 10
    warp right
    chase x<41.4 left`,
  'ten-seconds-ago': `
    rec
    wait 3.6
    go 3.6
    use
    wait 0.2
    cut
    go 24.8
    on a
    go 28.4
    go 30.4
    rec
    wait 3.4
    use
    wait 0.2
    cut
    go 40.4
    on b
    use
    go 45.6`,
  sideways: `
    run 9
    when on>0
    chase y>4.2 up
    up 0.45 jump
    up 0.3
    chase y>9.1 up
    up 0.45 jump
    chase x>16 up
    land
    go 22.4
    use
    go 20.4
    use
    go 21
    throw 34 14
    wait 1.2
    go 22.4
    use
    on c
    go 23.2
    run 25
    land 31
    go 31
    hop 33.3
    go 36.8
    up 0.4 jump
    when on>0
    chase y>7.1 up
    up 0.45 jump
    up 0.12
    chase y>11.9 up
    up 0.35 jump
    chase x>41.6 right
    land
    go 47`,
  paradox: `
    go 5
    rec
    go 7.9
    wait 0.4
    cut
    go 10.5
    land
    go 14
    run 15.4
    land 16.5
    run 18.3
    land
    go 21.2
    A 18.9 2
    B 18 7
    go 22.5
    rise 15.4
    chase x<19.8 left
    warp still
    chase x>31.5 right
    land
    go 34.8
    rec
    go 36.2
    wait 0.3
    cut
    go 34.8
    wait 1.2
    hop 36.2
    hop 38
    use
    hop 41
    go 42.1
    right 0.1
    use
    wait 0.3
    rec
    go 42.6
    wait 0.4
    cut
    on c
    hop 45
    go 49.5
    use
    run 52.9
    when y>14.4
    chase x>55.6 right
    land
    go 57`,
}
