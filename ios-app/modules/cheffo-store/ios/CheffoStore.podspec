Pod::Spec.new do |s|
  s.name = 'CheffoStore'
  s.version = '1.0.0'
  s.summary = 'Cheffo Doggo StoreKit subscriptions'
  s.homepage = 'https://cheffodoggo.com'
  s.license = 'Proprietary'
  s.author = 'Cheffo Doggo'
  s.platforms = { :ios => '16.4' }
  s.source = { :git => 'https://github.com/Bharv1122/cheffo.git' }
  s.static_framework = true
  s.swift_version = '5.9'
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'StoreKit'
  s.source_files = '**/*.swift'
end
