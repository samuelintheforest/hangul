cmake_minimum_required(VERSION 3.16)
project(hangu_nds_host_tests LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

option(BUILD_HOST_TESTS "Build host C++ unit tests" ON)

if(BUILD_HOST_TESTS)
  enable_testing()
  add_executable(hangu_host_tests
    tests/host_tests.cpp
    source/core/hangul_ime.cpp
    source/core/nlp_engine.cpp
    source/core/vocab_store.cpp
    source/core/progress_service.cpp
    source/core/cart_save.cpp
    source/core/font_engine.cpp
    source/core/canvas_2d.cpp
    source/core/audio_engine.cpp
  )
  target_include_directories(hangu_host_tests PRIVATE include)
  target_compile_options(hangu_host_tests PRIVATE -Wall -Wextra -O2)
  add_test(NAME hangu_host_tests COMMAND hangu_host_tests WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR})
endif()
