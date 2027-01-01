# Android test checklist (not yet performed)

Open the Pages URL in Chrome on the phone, or run `npm run dev -- --host` and open the computer's LAN address.

- [ ] Loads in landscape; controls clear of the notch and system navigation
- [ ] Both sticks together with JUMP and THRUST (three or four fingers)
- [ ] Sliding a finger off a stick keeps it active
- [ ] Rotate, switch apps, pull the notification shade while holding a control: nothing stays stuck
- [ ] Page never scrolls, zooms or opens a context menu during play
- [ ] Landing, platform edges, ramp, one-way platforms, walls
- [ ] Release THRUST while rising: the player keeps rising briefly
- [ ] Debug readout: frame time near 16.7 ms on the target phone
- [ ] Five minutes of play without slowdown or reload
