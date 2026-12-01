#pragma once

#include "scenes/scene.hpp"
#include <memory>

namespace hangu {

std::unique_ptr<Scene> createDashboardScene();
std::unique_ptr<Scene> createMatchScene();
std::unique_ptr<Scene> createSentencesScene();
std::unique_ptr<Scene> createConjugationScene();
std::unique_ptr<Scene> createNumbersScene();
std::unique_ptr<Scene> createFlashcardsScene();
std::unique_ptr<Scene> createPositions3DScene();
std::unique_ptr<Scene> createCalendarScene();
std::unique_ptr<Scene> createGrammarScene();

} // namespace hangu
