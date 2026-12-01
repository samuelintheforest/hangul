#pragma once

#include "core/app_context.hpp"
#include "core/ime_widget.hpp"

namespace hangu {

class Scene {
public:
  virtual ~Scene() = default;
  virtual void onEnter(AppContext& ctx) = 0;
  virtual void onExit(AppContext& ctx) { ctx.use3DOnTop = false; }
  virtual void update(AppContext& ctx, const InputState& in) = 0;
  virtual void renderTop(AppContext& ctx, Canvas2D& top) = 0;
  virtual void renderBottom(AppContext& ctx, Canvas2D& bot) = 0;
  virtual void render3D(AppContext& ctx) { (void)ctx; }
};

// Reusable helper for drawing and interacting with Session Summary across all games
void drawSessionSummaryTop(Canvas2D& top, const SessionSummary& sum, const VocabStore& vocab,
                           const ProgressService& prog, const ThemePalette& pal);
// Returns: 0 = none, 1 = Play Again, 2 = Retry Missed, 3 = Dashboard
int updateAndDrawSessionSummaryBottom(Canvas2D& bot, const SessionSummary& sum, const InputState& in,
                                      bool allowMissedRetry, const ThemePalette& pal);

} // namespace hangu
