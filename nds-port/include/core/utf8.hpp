#pragma once

#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

namespace hangu {

inline uint32_t fnv1a32(std::string_view text) {
  uint32_t h = 0x811C9DC5u;
  for (unsigned char c : text) {
    h ^= static_cast<uint32_t>(c);
    h *= 0x01000193u;
  }
  return h;
}

inline std::vector<uint32_t> utf8ToCodepoints(std::string_view s) {
  std::vector<uint32_t> out;
  out.reserve(s.size());
  size_t i = 0;
  const size_t n = s.size();
  while (i < n) {
    unsigned char c = static_cast<unsigned char>(s[i]);
    if (c < 0x80u) {
      out.push_back(c);
      i += 1;
    } else if ((c & 0xE0u) == 0xC0u && i + 1 < n) {
      uint32_t cp = ((c & 0x1Fu) << 6) | (static_cast<unsigned char>(s[i + 1]) & 0x3Fu);
      out.push_back(cp);
      i += 2;
    } else if ((c & 0xF0u) == 0xE0u && i + 2 < n) {
      uint32_t cp = ((c & 0x0Fu) << 12) |
                    ((static_cast<unsigned char>(s[i + 1]) & 0x3Fu) << 6) |
                    (static_cast<unsigned char>(s[i + 2]) & 0x3Fu);
      out.push_back(cp);
      i += 3;
    } else if ((c & 0xF8u) == 0xF0u && i + 3 < n) {
      uint32_t cp = ((c & 0x07u) << 18) |
                    ((static_cast<unsigned char>(s[i + 1]) & 0x3Fu) << 12) |
                    ((static_cast<unsigned char>(s[i + 2]) & 0x3Fu) << 6) |
                    (static_cast<unsigned char>(s[i + 3]) & 0x3Fu);
      out.push_back(cp);
      i += 4;
    } else {
      i += 1;
    }
  }
  return out;
}

inline void appendCodepointUtf8(std::string& out, uint32_t cp) {
  if (cp < 0x80u) {
    out.push_back(static_cast<char>(cp));
  } else if (cp < 0x800u) {
    out.push_back(static_cast<char>(0xC0u | (cp >> 6)));
    out.push_back(static_cast<char>(0x80u | (cp & 0x3Fu)));
  } else if (cp < 0x10000u) {
    out.push_back(static_cast<char>(0xE0u | (cp >> 12)));
    out.push_back(static_cast<char>(0x80u | ((cp >> 6) & 0x3Fu)));
    out.push_back(static_cast<char>(0x80u | (cp & 0x3Fu)));
  } else {
    out.push_back(static_cast<char>(0xF0u | (cp >> 18)));
    out.push_back(static_cast<char>(0x80u | ((cp >> 12) & 0x3Fu)));
    out.push_back(static_cast<char>(0x80u | ((cp >> 6) & 0x3Fu)));
    out.push_back(static_cast<char>(0x80u | (cp & 0x3Fu)));
  }
}

inline std::string codepointsToUtf8(const std::vector<uint32_t>& cps) {
  std::string out;
  out.reserve(cps.size() * 2);
  for (uint32_t cp : cps) {
    appendCodepointUtf8(out, cp);
  }
  return out;
}

inline std::string stripParentheses(std::string_view text) {
  std::string out;
  out.reserve(text.size());
  int depth = 0;
  for (char c : text) {
    if (c == '(') {
      depth++;
    } else if (c == ')') {
      if (depth > 0) depth--;
    } else if (depth == 0) {
      out.push_back(c);
    }
  }
  // Trim leading/trailing spaces
  size_t s = 0;
  while (s < out.size() && (out[s] == ' ' || out[s] == '\t')) s++;
  size_t e = out.size();
  while (e > s && (out[e - 1] == ' ' || out[e - 1] == '\t')) e--;
  return out.substr(s, e - s);
}

inline std::vector<std::string> splitWhitespace(std::string_view text) {
  std::vector<std::string> tokens;
  size_t i = 0;
  while (i < text.size()) {
    while (i < text.size() && (text[i] == ' ' || text[i] == '\t')) i++;
    size_t start = i;
    while (i < text.size() && text[i] != ' ' && text[i] != '\t') i++;
    if (i > start) {
      tokens.emplace_back(text.substr(start, i - start));
    }
  }
  return tokens;
}

} // namespace hangu
