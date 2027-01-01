/** What each placement group does and what the audit can't see, which its own --help ends with. */
export const mountNotes = `PLACEMENT GROUPS
Fix the placer, not the piece: a floating or clipping prop comes from a wrong height, a missing ray
to the ground or a missing spacing rule, and that fix clears every piece it placed. Never mark a
piece to silence its finding. Mark it only where that is the design, in the scene or in the code
that places it: lamp.add_to_group(&"placement:hung").

  group                floats   clips    holds others up, and what it is for
  (none)               checked  checked  yes: props
  placement:hung       -        checked  yes: lamps, signs, wall fittings, vines
  placement:contact    checked  -        yes: piles, planting, litter, rock set in the ground
  placement:structure  -        -        yes: walls, floors, shells
  placement:ground     -        -        yes: terrain: a foot under it is buried, so held
  placement:water      -        -        no: a water surface: a foot under it is held
  placement:attached   -        -        yes: a part audited through its body
  placement:unseen     -        -        no: grass blades, light shafts, haze cards

  A node's descendants inherit its group until one has its own; placement:none makes a node under a
  marked one a plain prop again. A piece wider than tolerance.wide, a GridMap's cells and a CSG
  shape are structure without a mark. Mark a terrain's physics body as ground too when the terrain
  draws no mesh node.

LIMITS
  A prop's collider in a separate body supports it, even where its mesh floats over that collider.
  Thin tubes (rails, lounger frames) rarely show clipping.
  An open single-sided shell supports nothing behind its back faces.
  The parts of one imported model never clip each other, unless it is wider than tolerance.wide.
  A skinned mesh is audited in its rest pose.`
