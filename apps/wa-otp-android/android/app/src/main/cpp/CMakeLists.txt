cmake_minimum_required(VERSION 3.22.1)
project("node-bridge")

# libnode.so + headers are fetched at build time by
# scripts/prepare-assets.sh from nodejs-mobile-react-native@18.20.4:
#   src/main/jniLibs/arm64-v8a/libnode.so
#   src/main/cpp/libnode/include/node/*.h
add_library(node SHARED IMPORTED)
set_target_properties(node PROPERTIES IMPORTED_LOCATION
    ${CMAKE_SOURCE_DIR}/../jniLibs/${ANDROID_ABI}/libnode.so)

add_library(node-bridge SHARED node-bridge.cpp)
target_include_directories(node-bridge PRIVATE ${CMAKE_SOURCE_DIR}/libnode/include)
target_link_libraries(node-bridge node log)
